import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CODEX_HOOK_MARK, codexHookBlock, mergeCodexHooks, removeCodexHooks, runCodexSetup } from './codex-setup';

const EVENTS = ['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PermissionRequest', 'SubagentStart', 'SubagentStop', 'Stop'];
const theirs = { hooks: [{ type: 'command', command: 'python3 ~/.codex/hooks/mine.py' }] };
const commandsOf = (file: Record<string, unknown>, event: string): string[] =>
  ((file.hooks as Record<string, Array<{ hooks: Array<{ command: string }> }>>)[event] ?? []).flatMap((e) => e.hooks.map((h) => h.command));

describe('codexHookBlock', () => {
  it('registers the nine events, each through codex-hook.sh by the stable link', () => {
    const block = codexHookBlock(4823);
    expect(Object.keys(block.hooks).sort()).toEqual([...EVENTS].sort());
    for (const event of EVENTS) {
      const [cmd] = commandsOf(block, event);
      expect(cmd).toContain('"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/team8/plugin/bin/codex-hook.sh"');
      expect(cmd).toContain(CODEX_HOOK_MARK);
      expect(cmd.startsWith('OCTO_PORT=4823 ')).toBe(true);
    }
  });
  it('keeps each timeout inside what Codex allows and equal to the one the script is given', () => {
    const hooks = codexHookBlock(4823).hooks as Record<string, Array<{ hooks: Array<{ command: string; timeout: number }> }>>;
    expect(hooks.SessionEnd[0].hooks[0].timeout).toBeLessThanOrEqual(3);
    expect(hooks.PermissionRequest[0].hooks[0].timeout).toBe(600);
    expect(hooks.PermissionRequest[0].hooks[0].command.endsWith(' 600')).toBe(true);
    for (const event of EVENTS) {
      const h = hooks[event][0].hooks[0];
      expect(Number(h.command.split(' ').pop())).toBeLessThanOrEqual(h.timeout);
    }
  });
  it('moves the port', () => {
    expect(commandsOf(codexHookBlock(5000), 'Stop')[0].startsWith('OCTO_PORT=5000 ')).toBe(true);
  });
});

describe('mergeCodexHooks / removeCodexHooks', () => {
  it('adds the block to an empty file', () => {
    const merged = mergeCodexHooks({}, 4823);
    for (const event of EVENTS) expect(commandsOf(merged, event)).toHaveLength(1);
  });
  it('keeps what is not team8’s: other keys, other events, other entries on the same event', () => {
    const file = { description: 'mine', hooks: { Stop: [theirs], Interrupt: [theirs] } };
    const merged = mergeCodexHooks(file, 4823);
    expect(merged.description).toBe('mine');
    expect(commandsOf(merged, 'Interrupt')).toEqual(['python3 ~/.codex/hooks/mine.py']);
    expect(commandsOf(merged, 'Stop')[0]).toBe('python3 ~/.codex/hooks/mine.py');
    expect(commandsOf(merged, 'Stop')).toHaveLength(2);
  });
  it('is the same after a second run, and moves the port without doubling', () => {
    const once = mergeCodexHooks({ hooks: { Stop: [theirs] } }, 4823);
    expect(mergeCodexHooks(once, 4823)).toEqual(once);
    expect(commandsOf(mergeCodexHooks(once, 5000), 'Stop')).toHaveLength(2);
  });
  it('removes its own entries and nothing else, dropping an event it leaves empty', () => {
    const file = { description: 'mine', hooks: { Stop: [theirs], Interrupt: [theirs] } };
    expect(removeCodexHooks(mergeCodexHooks(file, 4823))).toEqual(file);
    expect(removeCodexHooks(mergeCodexHooks({}, 4823))).toEqual({ hooks: {} });
  });
});

describe('runCodexSetup', () => {
  let dir: string;
  let hooksPath: string;
  let linkPath: string;
  let pluginDir: string;
  const opts = (over: Partial<Parameters<typeof runCodexSetup>[0]> = {}) => ({
    hooksPath, linkPath, pluginDir, port: 4823, confirm: true, hasCodex: true, ...over,
  });
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-setup-'));
    hooksPath = path.join(dir, 'codex', 'hooks.json');
    linkPath = path.join(dir, 'claude', 'team8', 'plugin');
    pluginDir = path.join(dir, 'plugin-1.2.3');
    await fs.mkdir(pluginDir, { recursive: true });
  });
  afterEach(() => fs.rm(dir, { recursive: true, force: true }));

  it('does nothing and says nothing when codex is not on the machine', async () => {
    expect(await runCodexSetup(opts({ hasCodex: false }))).toBe('');
    await expect(fs.stat(hooksPath)).rejects.toThrow();
    await expect(fs.lstat(linkPath)).rejects.toThrow();
  });
  it('writes nothing without --yes', async () => {
    const out = await runCodexSetup(opts({ confirm: false }));
    expect(out).toContain(hooksPath);
    await expect(fs.stat(hooksPath)).rejects.toThrow();
  });
  it('writes the hooks, points the link at the plugin and says the hooks need trusting', async () => {
    const out = await runCodexSetup(opts());
    expect(commandsOf(JSON.parse(await fs.readFile(hooksPath, 'utf8')), 'Stop')).toHaveLength(1);
    expect(await fs.readlink(linkPath)).toBe(pluginDir);
    expect(out).toContain('/hooks');
  });
  it('backs up the file it found, once', async () => {
    await fs.mkdir(path.dirname(hooksPath), { recursive: true });
    const original = `${JSON.stringify({ hooks: { Stop: [theirs] } }, null, 2)}\n`;
    await fs.writeFile(hooksPath, original);
    await runCodexSetup(opts());
    await runCodexSetup(opts({ port: 5000 }));
    expect(await fs.readFile(`${hooksPath}.team8.bak`, 'utf8')).toBe(original);
  });
  it('re-points a link an older install left behind', async () => {
    await runCodexSetup(opts());
    const newer = path.join(dir, 'plugin-1.2.4');
    await fs.mkdir(newer);
    await runCodexSetup(opts({ pluginDir: newer }));
    expect(await fs.readlink(linkPath)).toBe(newer);
  });
  it('uninstall removes the hooks and the link and keeps the user’s own', async () => {
    await fs.mkdir(path.dirname(hooksPath), { recursive: true });
    await fs.writeFile(hooksPath, JSON.stringify({ hooks: { Stop: [theirs] } }));
    await runCodexSetup(opts());
    await runCodexSetup(opts({ uninstall: true }));
    expect(JSON.parse(await fs.readFile(hooksPath, 'utf8'))).toEqual({ hooks: { Stop: [theirs] } });
    await expect(fs.lstat(linkPath)).rejects.toThrow();
  });
  it('stops on a hooks file it cannot parse, and leaves it as it was', async () => {
    await fs.mkdir(path.dirname(hooksPath), { recursive: true });
    await fs.writeFile(hooksPath, '{broken');
    const out = await runCodexSetup(opts());
    expect(out).toContain('not valid JSON');
    expect(await fs.readFile(hooksPath, 'utf8')).toBe('{broken');
  });

  const writeHooks = async (text: string) => {
    await fs.mkdir(path.dirname(hooksPath), { recursive: true });
    await fs.writeFile(hooksPath, text);
  };

  it.each(['[]', 'null', '"hooks"', '{"hooks":[]}', '{"hooks":"none"}'])(
    'refuses %s as not a hooks file, and leaves it and the link alone',
    async (text) => {
      await writeHooks(text);
      const out = await runCodexSetup(opts());
      expect(out).toContain('not a hooks file');
      expect(await fs.readFile(hooksPath, 'utf8')).toBe(text);
      await expect(fs.lstat(linkPath)).rejects.toThrow();
    },
  );
  it('keeps an event whose value is not a list as it is, on install and on uninstall', async () => {
    await writeHooks(JSON.stringify({ hooks: { Stop: 'mine', Interrupt: [] } }));
    await runCodexSetup(opts());
    const installed = JSON.parse(await fs.readFile(hooksPath, 'utf8'));
    expect(installed.hooks.Stop).toBe('mine');
    expect(installed.hooks.Interrupt).toEqual([]);
    expect(commandsOf(installed, 'SessionStart')).toHaveLength(1);
    await runCodexSetup(opts({ uninstall: true }));
    expect(JSON.parse(await fs.readFile(hooksPath, 'utf8'))).toEqual({ hooks: { Stop: 'mine', Interrupt: [] } });
  });
  it('uninstall with no hooks file creates none', async () => {
    await runCodexSetup(opts({ uninstall: true }));
    await expect(fs.stat(hooksPath)).rejects.toThrow();
  });
  it('uninstall leaves a file that holds none of its entries byte for byte', async () => {
    const text = '{"hooks":{"Stop":[],"Interrupt":[{"hooks":[]}]}}';
    await writeHooks(text);
    await runCodexSetup(opts({ uninstall: true }));
    expect(await fs.readFile(hooksPath, 'utf8')).toBe(text);
  });
  it('install over a file that already holds exactly its hooks rewrites nothing and backs up nothing', async () => {
    const text = JSON.stringify(mergeCodexHooks({ hooks: { Stop: [theirs] } }, 4823));
    await writeHooks(text);
    await runCodexSetup(opts());
    expect(await fs.readFile(hooksPath, 'utf8')).toBe(text);
    await expect(fs.stat(`${hooksPath}.team8.bak`)).rejects.toThrow();
  });
  it('writes through a symlinked hooks.json and keeps it a symlink', async () => {
    const real = path.join(dir, 'dotfiles', 'codex-hooks.json');
    await fs.mkdir(path.dirname(real), { recursive: true });
    await fs.writeFile(real, '{}');
    await fs.mkdir(path.dirname(hooksPath), { recursive: true });
    await fs.symlink(real, hooksPath);
    await runCodexSetup(opts());
    expect((await fs.lstat(hooksPath)).isSymbolicLink()).toBe(true);
    expect(commandsOf(JSON.parse(await fs.readFile(real, 'utf8')), 'Stop')).toHaveLength(1);
  });
  it('removes its temp file when the write fails, and says so', async () => {
    await writeHooks('{}');
    const rename = vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('disk full'));
    try {
      const out = await runCodexSetup(opts());
      expect(out).toContain('disk full');
    } finally {
      rename.mockRestore();
    }
    expect(await fs.readFile(hooksPath, 'utf8')).toBe('{}');
    expect((await fs.readdir(path.dirname(hooksPath))).filter((n) => n.endsWith('.tmp'))).toEqual([]);
  });
  it('makes the link before it writes the hooks', async () => {
    await writeHooks('{}');
    const realHooks = await fs.realpath(hooksPath);
    const rename = vi.spyOn(fs, 'rename');
    try {
      await runCodexSetup(opts());
      const hooksWrite = rename.mock.calls.findIndex(([, to]) => to === realHooks);
      const linkWrite = rename.mock.calls.findIndex(([, to]) => to === linkPath);
      expect(linkWrite).toBeGreaterThanOrEqual(0);
      expect(linkWrite).toBeLessThan(hooksWrite);
    } finally {
      rename.mockRestore();
    }
  });
  it('writes nothing when the link path is a real directory, and says so', async () => {
    await fs.mkdir(linkPath, { recursive: true });
    const out = await runCodexSetup(opts());
    expect(out).toContain(linkPath);
    await expect(fs.stat(hooksPath)).rejects.toThrow();
    expect((await fs.lstat(linkPath)).isDirectory()).toBe(true);
  });
  it('uninstall never removes a real directory at the link path', async () => {
    await fs.mkdir(linkPath, { recursive: true });
    await runCodexSetup(opts({ uninstall: true }));
    expect((await fs.lstat(linkPath)).isDirectory()).toBe(true);
  });
  it.each(['{"other":1}', '{}', '  \n'])('uninstall leaves %j, which holds no hooks, byte for byte', async (text) => {
    await writeHooks(text);
    await runCodexSetup(opts({ uninstall: true }));
    expect(await fs.readFile(hooksPath, 'utf8')).toBe(text);
  });
  it('uninstall keeps the link when the hooks could not be written, so the hooks still reach the plugin', async () => {
    await runCodexSetup(opts());
    const rename = vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('disk full'));
    try {
      expect(await runCodexSetup(opts({ uninstall: true }))).toContain('disk full');
    } finally {
      rename.mockRestore();
    }
    expect(await fs.readlink(linkPath)).toBe(pluginDir);
  });
  it('names the events it could not hook because the file has something else there', async () => {
    await writeHooks(JSON.stringify({ hooks: { Stop: 'mine' } }));
    const out = await runCodexSetup(opts());
    expect(out).toContain('not hooked, your file has something else there: Stop');
  });
  it('refuses a hooks.json that is a symlink to nothing, and writes nothing', async () => {
    await fs.mkdir(path.dirname(hooksPath), { recursive: true });
    await fs.symlink(path.join(dir, 'gone.json'), hooksPath);
    const out = await runCodexSetup(opts());
    expect(out).toContain('symlink');
    expect((await fs.lstat(hooksPath)).isSymbolicLink()).toBe(true);
    await expect(fs.stat(path.join(dir, 'gone.json'))).rejects.toThrow();
  });
});
