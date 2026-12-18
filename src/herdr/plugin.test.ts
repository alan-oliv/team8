import { execFileSync } from 'node:child_process';
import { accessSync, constants, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PLUGIN = path.join(ROOT, 'plugin');
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

describe('the one team8 plugin', () => {
  it('is the only plugin in the marketplace, and there is no second plugin folder', () => {
    const { plugins } = json(path.join(ROOT, '.claude-plugin/marketplace.json')) as { plugins: Array<{ name: string; source: string }> };
    expect(plugins).toEqual([expect.objectContaining({ name: 'team8', source: './plugin' })]);
    expect(readdirSync(ROOT).filter((f) => f.startsWith('plugin'))).toEqual(['plugin']);
    expect(Object.keys(json(path.join(ROOT, 'package.json')).scripts).filter((k) => k.endsWith(':herdr'))).toEqual([]);
  });

  it('ships the shim and the herdr scripts executable', () => {
    for (const f of ['shim/tmux', 'bin/herdr-session.sh', 'bin/console-post.sh', 'bin/task-gate.sh', 'bin/agent-gate.sh']) {
      expect(() => accessSync(path.join(PLUGIN, f), constants.X_OK), f).not.toThrow();
    }
    expect(existsSync(path.join(PLUGIN, 'bin/herdr-mode.sh'))).toBe(true);
  });

  it('re-points the shim link at every session start', () => {
    const { hooks } = json(path.join(PLUGIN, 'hooks/hooks.json')) as { hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>> };
    const commands = hooks.SessionStart.flatMap((g) => g.hooks.map((h) => h.command));
    expect(commands).toContain('"${CLAUDE_PLUGIN_ROOT}/bin/herdr-session.sh"');
  });

  it('ships every script its hooks and commands name under the plugin root', () => {
    const files = [path.join(PLUGIN, 'hooks/hooks.json'), ...readdirSync(path.join(PLUGIN, 'commands')).map((f) => path.join(PLUGIN, 'commands', f))];
    const named = new Set(
      files.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/(bin\/[A-Za-z0-9_./-]+)/g)].map((m) => m[1])),
    );
    expect(named).toContain('bin/console-post.sh');
    for (const f of named) expect(existsSync(path.join(PLUGIN, f)), f).toBe(true);
  });

  it('gives setup a claude() function that parses', () => {
    const setup = readFileSync(path.join(PLUGIN, 'commands/setup.md'), 'utf8');
    const block = /# >>> team8-herdr >>>\n[\s\S]*?# <<< team8-herdr <<</.exec(setup)?.[0] ?? '';
    expect(block).toContain('command claude --teammate-mode tmux "$@"');
    expect(block).toContain('${CLAUDE_CONFIG_DIR:-$HOME/.claude}/team8-herdr/shim');
    expect(() => execFileSync('bash', ['-n'], { input: block })).not.toThrow();
  });

  describe('the setup command writing the claude() function into an rc file', () => {
    const setup = () => readFileSync(path.join(PLUGIN, 'commands/setup.md'), 'utf8');
    const script = () => [...setup().matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]).find((b) => b.includes("BLOCK='")) ?? '';
    const run = (home: string) =>
      execFileSync('bash', ['-c', script()], { env: { PATH: process.env.PATH ?? '', HOME: home, SHELL: '/bin/zsh' }, encoding: 'utf8' });
    const withHome = (rc: string, fn: (home: string, file: string) => void) => {
      const home = mkdtempSync(path.join(os.tmpdir(), 'setup-rc-'));
      const file = path.join(home, '.zshrc');
      writeFileSync(file, rc);
      try {
        fn(home, file);
      } finally {
        rmSync(home, { recursive: true, force: true });
      }
    };

    it('writes one block, however often it runs, and keeps the lines already there', () => {
      withHome('export A=1\nalias b=2', (home, file) => {
        run(home);
        run(home);
        const text = readFileSync(file, 'utf8');
        expect(text.match(/^# >>> team8-herdr >>>$/gm)).toHaveLength(1);
        expect(text.match(/^# <<< team8-herdr <<<$/gm)).toHaveLength(1);
        expect(text.split('\n').slice(0, 2)).toEqual(['export A=1', 'alias b=2']);
        expect(text).not.toContain('\n\n');
      });
    });

    it('stops and leaves the file untouched when a marker is missing', () => {
      const rc = 'export A=1\n# >>> team8-herdr >>>\nkeep me\n';
      withHome(rc, (home, file) => {
        expect(run(home)).toMatch(/^STOP:/);
        expect(readFileSync(file, 'utf8')).toBe(rc);
      });
    });
  });
});
