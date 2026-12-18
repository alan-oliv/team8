import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** A killed terminal sends no SessionEnd; this long with no hook and no rollout write and the session is gone. */
export const CODEX_QUIET_MS = 60 * 60_000;
// lastEvent moves on every tool call; the file only needs it to the minute.
const SAVE_EVERY_MS = 60_000;

export function codexHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.CODEX_HOME || path.join(os.homedir(), '.codex');
}

export function isCodexRollout(transcriptPath: string | undefined, sessionsRoot: string): boolean {
  if (!transcriptPath) return false;
  const rel = path.relative(sessionsRoot, transcriptPath);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

export interface CodexSession {
  id: string;
  rollout: string;
  cwd: string;
  model?: string;
  firstSeen: number;
  lastEvent: number;
  /** Between a UserPromptSubmit and the next Stop. */
  busy: boolean;
}

export interface CodexHook {
  sessionId: string;
  transcriptPath: string;
  cwd?: string;
  model?: string;
  event: string;
  /** Fired inside a Codex subagent: it carries the parent's session id but the subagent's own rollout. */
  subagent?: boolean;
}

export interface CodexSessions {
  seen(hook: CodexHook): void;
  live(): CodexSession[];
  get(id: string): CodexSession | undefined;
}

export function createCodexSessions(opts: {
  file: string;
  sessionsRoot: string;
  now?: () => number;
  mtimeOf?: (file: string) => number | undefined;
}): CodexSessions {
  const now = opts.now ?? Date.now;
  const mtimeOf =
    opts.mtimeOf ??
    ((file: string) => {
      try {
        return fs.statSync(file).mtimeMs;
      } catch {
        return undefined;
      }
    });

  const byId = new Map<string, CodexSession>();
  try {
    const saved: unknown = JSON.parse(fs.readFileSync(opts.file, 'utf8'));
    for (const s of Array.isArray(saved) ? (saved as CodexSession[]) : []) {
      if (typeof s?.id === 'string' && typeof s.rollout === 'string' && typeof s.firstSeen === 'number' && typeof s.lastEvent === 'number')
        byId.set(s.id, s);
    }
  } catch {
    // no file yet, or one a crash left half-written: start empty
  }

  let savedAt = 0;
  const save = (): void => {
    savedAt = now();
    try {
      fs.mkdirSync(path.dirname(opts.file), { recursive: true });
      const tmp = `${opts.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, `${JSON.stringify([...byId.values()], null, 2)}\n`);
      fs.renameSync(tmp, opts.file);
    } catch {
      // the registry still works for this run; only a restart loses it
    }
  };

  const quiet = (s: CodexSession): boolean =>
    now() - Math.max(s.lastEvent, mtimeOf(s.rollout) ?? 0) > CODEX_QUIET_MS;

  const live = (): CodexSession[] => {
    let dropped = false;
    for (const s of [...byId.values()]) {
      if (quiet(s)) dropped = byId.delete(s.id) || dropped;
    }
    if (dropped) save();
    return [...byId.values()].sort((a, b) => a.firstSeen - b.firstSeen);
  };

  return {
    seen(hook) {
      if (!isCodexRollout(hook.transcriptPath, opts.sessionsRoot)) return;
      if (hook.event === 'SessionEnd') {
        if (byId.delete(hook.sessionId)) save();
        return;
      }
      const prev = byId.get(hook.sessionId);
      if (hook.subagent) {
        if (prev) prev.lastEvent = now();
        return;
      }
      const next: CodexSession = {
        id: hook.sessionId,
        rollout: hook.transcriptPath,
        cwd: hook.cwd ?? prev?.cwd ?? '',
        ...((hook.model ?? prev?.model) ? { model: hook.model ?? prev?.model } : {}),
        firstSeen: prev?.firstSeen ?? now(),
        lastEvent: now(),
        busy: hook.event === 'UserPromptSubmit' ? true : hook.event === 'Stop' ? false : (prev?.busy ?? false),
      };
      byId.set(next.id, next);
      const changed =
        !prev || prev.cwd !== next.cwd || prev.model !== next.model || prev.busy !== next.busy || prev.rollout !== next.rollout;
      if (changed || now() - savedAt >= SAVE_EVERY_MS) save();
    },
    live,
    get: (id) => live().find((s) => s.id === id),
  };
}

/** The name Codex gave the thread, from its own index; the newest line for the id wins. */
export async function threadNameOf(home: string, id: string): Promise<string | undefined> {
  let text: string;
  try {
    text = await fs.promises.readFile(path.join(home, 'session_index.jsonl'), 'utf8');
  } catch {
    return undefined;
  }
  let name: string | undefined;
  for (const raw of text.split('\n')) {
    if (!raw.includes(id)) continue;
    try {
      const row = JSON.parse(raw) as { id?: string; thread_name?: string };
      if (row.id === id && typeof row.thread_name === 'string' && row.thread_name !== '') name = row.thread_name;
    } catch {
      // a line being written as we read
    }
  }
  return name;
}
