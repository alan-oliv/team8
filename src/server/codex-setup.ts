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

function withoutOurs(file: Record<string, unknown>): Hooks {
  const hooks: Hooks = {};
  for (const [event, entries] of Object.entries((file.hooks ?? {}) as Hooks)) {
    const kept = (Array.isArray(entries) ? entries : []).filter((e) => !isOurs(e));
    if (kept.length > 0) hooks[event] = kept;
  }
  return hooks;
}

export function mergeCodexHooks(file: Record<string, unknown>, port: number): Record<string, unknown> {
  const hooks = withoutOurs(file);
  for (const [event, entries] of Object.entries(codexHookBlock(port).hooks)) {
    hooks[event] = [...(hooks[event] ?? []), ...entries];
  }
  return { ...file, hooks };
}

export function removeCodexHooks(file: Record<string, unknown>): Record<string, unknown> {
  return { ...file, hooks: withoutOurs(file) };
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

  let raw: string | null = null;
  try {
    raw = await fs.readFile(opts.hooksPath, 'utf8');
  } catch {
    raw = null;
  }
  let current: Record<string, unknown> = {};
  if (raw !== null && raw.trim() !== '') {
    try {
      current = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      lines.push(`${opts.hooksPath} is not valid JSON, so it was left as it is. Fix it and run setup again.`);
      return lines.join('\n');
    }
  }

  const next = opts.uninstall ? removeCodexHooks(current) : mergeCodexHooks(current, opts.port);
  await fs.mkdir(path.dirname(opts.hooksPath), { recursive: true });
  if (!opts.uninstall && raw !== null) {
    // Once: a second run would save a file that already holds our hooks.
    await fs.copyFile(opts.hooksPath, `${opts.hooksPath}.team8.bak`, fs.constants.COPYFILE_EXCL).catch(() => undefined);
  }
  // Codex may be reading it; a rename is the only write that cannot tear it.
  const tmp = `${opts.hooksPath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`);
  await fs.rename(tmp, opts.hooksPath);

  await fs.rm(opts.linkPath, { force: true });
  if (opts.uninstall) {
    lines.push('removed.');
  } else {
    await fs.mkdir(path.dirname(opts.linkPath), { recursive: true });
    await fs.symlink(opts.pluginDir, opts.linkPath);
    lines.push(
      'written. Codex runs a new hook only after you trust it: open Codex, type /hooks, and trust the team8 entries.',
    );
  }
  return lines.join('\n');
}
