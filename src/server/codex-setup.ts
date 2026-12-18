import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { PLUGIN_DIR } from './lifecycle';

/** What marks a hook entry as team8's, whatever port or timeout it was written with. */
export const CODEX_HOOK_MARK = '/team8/plugin/bin/codex-hook.sh';
const SHIPPED_PORT = 'OCTO_PORT=4823 ';

type Entry = { hooks?: Array<{ command?: unknown }> };
type Hooks = Record<string, unknown[]>;

export function codexHookBlock(port: number): { hooks: Hooks } {
  const text = readFileSync(path.join(PLUGIN_DIR, 'codex-hooks.json'), 'utf8');
  return JSON.parse(text.split(SHIPPED_PORT).join(`OCTO_PORT=${port} `)) as { hooks: Hooks };
}

const isOurs = (entry: unknown): boolean =>
  Array.isArray((entry as Entry | undefined)?.hooks) &&
  (entry as Entry).hooks!.some((h) => typeof h?.command === 'string' && h.command.includes(CODEX_HOOK_MARK));

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The user's events without team8's entries. Only an event that held nothing but ours is dropped. */
function withoutOurs(file: Record<string, unknown>): Record<string, unknown> {
  const hooks: Record<string, unknown> = {};
  for (const [event, entries] of Object.entries((file.hooks ?? {}) as Record<string, unknown>)) {
    if (!Array.isArray(entries)) {
      hooks[event] = entries;
      continue;
    }
    const kept = entries.filter((e) => !isOurs(e));
    if (kept.length > 0 || entries.length === 0) hooks[event] = kept;
  }
  return hooks;
}

export function mergeCodexHooks(file: Record<string, unknown>, port: number): Record<string, unknown> {
  const hooks = withoutOurs(file);
  for (const [event, entries] of Object.entries(codexHookBlock(port).hooks)) {
    const theirs = hooks[event];
    // Not a list: Codex could not read ours in it either, and it is the user's to fix.
    if (theirs !== undefined && !Array.isArray(theirs)) continue;
    hooks[event] = [...(theirs ?? []), ...entries];
  }
  return { ...file, hooks };
}

export function removeCodexHooks(file: Record<string, unknown>): Record<string, unknown> {
  return file.hooks === undefined ? file : { ...file, hooks: withoutOurs(file) };
}

const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** Points `linkPath` at `target` by a rename, so a half-made link never replaces a working one. */
async function pointLink(linkPath: string, target: string): Promise<string | null> {
  const st = await fs.lstat(linkPath).catch(() => null);
  if (st?.isDirectory()) return `${linkPath} is a directory, not a link`;
  const tmp = `${linkPath}.${process.pid}.tmp`;
  try {
    await fs.mkdir(path.dirname(linkPath), { recursive: true });
    await fs.rm(tmp, { force: true });
    await fs.symlink(target, tmp);
    await fs.rename(tmp, linkPath);
    return null;
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    return `${linkPath} could not be pointed at the plugin: ${errText(err)}`;
  }
}

export async function runCodexSetup(opts: {
  hooksPath: string;
  /** `<claude home>/team8/plugin`: what the hook commands reach the plugin through. */
  linkPath: string;
  pluginDir: string;
  port: number;
  confirm: boolean;
  uninstall?: boolean;
  hasCodex: boolean;
}): Promise<string> {
  if (!opts.hasCodex) return '';
  const lines: string[] = ['', 'Codex:'];
  lines.push(
    opts.uninstall
      ? `This removes the console's hooks from ${opts.hooksPath}.`
      : `These hooks go into ${opts.hooksPath}, so a Codex session shows in the console:\n\n${JSON.stringify(codexHookBlock(opts.port), null, 2)}\n`,
  );
  if (!opts.confirm) return lines.join('\n');
  const done = (line: string): string => {
    lines.push(line);
    return lines.join('\n');
  };

  let raw: string | null;
  try {
    raw = await fs.readFile(opts.hooksPath, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      return done(`${opts.hooksPath} could not be read (${errText(err)}), so it was left as it is.`);
    }
    // A rename over it would replace the link with a plain file.
    if ((await fs.lstat(opts.hooksPath).catch(() => null))?.isSymbolicLink()) {
      return done(`${opts.hooksPath} is a symlink to a file that does not exist, so nothing was written.`);
    }
    raw = null;
  }
  let current: Record<string, unknown> = {};
  if (raw !== null && raw.trim() !== '') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return done(`${opts.hooksPath} is not valid JSON, so it was left as it is. Fix it and run setup again.`);
    }
    if (!isPlainObject(parsed) || (parsed.hooks !== undefined && !isPlainObject(parsed.hooks))) {
      return done(
        `${opts.hooksPath} is not a hooks file (an object whose "hooks" is an object), so it was left as it is.`,
      );
    }
    current = parsed;
  }

  if (!opts.uninstall) {
    // First: hooks naming a link that is not there would fail on every Codex event.
    const failed = await pointLink(opts.linkPath, opts.pluginDir);
    if (failed) return done(`${failed}. Nothing was written.`);
  }

  const next = opts.uninstall ? removeCodexHooks(current) : mergeCodexHooks(current, opts.port);
  const unchanged = raw === null ? opts.uninstall === true : JSON.stringify(next) === JSON.stringify(current);
  if (!unchanged) {
    const tmpOf = (target: string) => `${target}.${process.pid}.tmp`;
    let target = opts.hooksPath;
    try {
      // Through a symlinked hooks.json to its target, so the link stays a link.
      if (raw !== null) target = await fs.realpath(opts.hooksPath);
      await fs.mkdir(path.dirname(target), { recursive: true });
      if (!opts.uninstall && raw !== null) {
        // Once: a second run would save a file that already holds our hooks.
        await fs.copyFile(target, `${opts.hooksPath}.team8.bak`, fs.constants.COPYFILE_EXCL).catch(() => undefined);
      }
      // Codex may be reading it; a rename is the only write that cannot tear it.
      await fs.writeFile(tmpOf(target), `${JSON.stringify(next, null, 2)}\n`);
      await fs.rename(tmpOf(target), target);
    } catch (err) {
      await fs.rm(tmpOf(target), { force: true }).catch(() => undefined);
      return done(`${opts.hooksPath} could not be written (${errText(err)}); it is as it was.`);
    }
  }

  if (opts.uninstall) {
    // Only now: hooks left behind by a failed write must still reach the plugin.
    const st = await fs.lstat(opts.linkPath).catch(() => null);
    if (st?.isSymbolicLink()) await fs.rm(opts.linkPath, { force: true });
    return done('removed.');
  }
  const hooks = (current.hooks ?? {}) as Record<string, unknown>;
  const skipped = Object.keys(codexHookBlock(opts.port).hooks).filter(
    (event) => hooks[event] !== undefined && !Array.isArray(hooks[event]),
  );
  if (skipped.length > 0) lines.push(`not hooked, your file has something else there: ${skipped.join(', ')}`);
  return done(
    'written. Codex runs a new hook only after you trust it: open Codex, type /hooks, and trust the team8 entries.',
  );
}
