import { execFileSync } from 'node:child_process';
import { accessSync, constants, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const HERDR = path.join(ROOT, 'plugin-herdr');
const ORIGINAL = path.join(ROOT, 'plugin');
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

/** Every file under a folder, as paths relative to it. */
function tree(dir: string, base = dir): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? tree(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]))
    .sort();
}

beforeAll(() => {
  execFileSync('npm', ['run', 'build:herdr'], { cwd: ROOT, stdio: 'pipe' });
});

describe('plugin-herdr, after build:herdr', () => {
  it('is named team8 and carries the same version as plugin/', () => {
    const herdr = json(path.join(HERDR, '.claude-plugin/plugin.json'));
    expect(herdr.name).toBe('team8');
    expect(herdr.version).toBe(json(path.join(ORIGINAL, '.claude-plugin/plugin.json')).version);
  });

  it('is listed in the marketplace as team8-herdr', () => {
    const { plugins } = json(path.join(ROOT, '.claude-plugin/marketplace.json')) as { plugins: Array<{ name: string; source: string }> };
    expect(plugins.find((p) => p.name === 'team8-herdr')?.source).toBe('./plugin-herdr');
  });

  it('carries the same skills, agents, gates and measure bundle as plugin/, byte for byte', () => {
    for (const dir of ['skills', 'agents']) {
      const files = tree(path.join(ORIGINAL, dir));
      expect(tree(path.join(HERDR, dir))).toEqual(files);
      for (const f of files) expect(readFileSync(path.join(HERDR, dir, f)).equals(readFileSync(path.join(ORIGINAL, dir, f))), f).toBe(true);
    }
    for (const f of ['bin/task-gate.sh', 'bin/agent-gate.sh', 'commands/measure.md', 'dist/server/index.js']) {
      expect(readFileSync(path.join(HERDR, f)).equals(readFileSync(path.join(ORIGINAL, f))), f).toBe(true);
    }
  });

  it('keeps its scripts executable', () => {
    for (const f of ['shim/tmux', 'bin/herdr-session.sh', 'bin/task-gate.sh', 'bin/agent-gate.sh']) {
      expect(() => accessSync(path.join(HERDR, f), constants.X_OK), f).not.toThrow();
    }
  });

  it('hooks only the two gates and the session-start script, and nothing of the console', () => {
    const raw = readFileSync(path.join(HERDR, 'hooks/hooks.json'), 'utf8');
    const { hooks, modules } = JSON.parse(raw) as { hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>>; modules?: unknown };
    const commands = Object.values(hooks).flatMap((groups) => groups.flatMap((g) => g.hooks.map((h) => h.command)));
    expect(commands.sort()).toEqual([
      '"${CLAUDE_PLUGIN_ROOT}/bin/agent-gate.sh"',
      '"${CLAUDE_PLUGIN_ROOT}/bin/herdr-session.sh"',
      '"${CLAUDE_PLUGIN_ROOT}/bin/task-gate.sh"',
    ]);
    expect(modules).toBeUndefined();
    expect(raw).not.toContain('4823');
    expect(existsSync(path.join(HERDR, 'settings.json'))).toBe(false);
  });

  it('ships every file its hooks, commands, skills and agents name under the plugin root', () => {
    const docs = ['commands', 'skills', 'agents'].flatMap((d) =>
      tree(path.join(HERDR, d))
        .filter((f) => f.endsWith('.md'))
        .map((f) => path.join(HERDR, d, f)),
    );
    const named = new Set(
      [path.join(HERDR, 'hooks/hooks.json'), ...docs].flatMap((file) =>
        [...readFileSync(file, 'utf8').matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([A-Za-z0-9_./-]+)/g)].map((m) => m[1]),
      ),
    );
    expect(named).toContain('dist/server/index.js');
    for (const f of named) expect(existsSync(path.join(HERDR, f)), f).toBe(true);
  });

  it('gives setup a claude() function that parses', () => {
    const setup = readFileSync(path.join(HERDR, 'commands/setup.md'), 'utf8');
    const block = /# >>> team8-herdr >>>\n[\s\S]*?# <<< team8-herdr <<</.exec(setup)?.[0] ?? '';
    expect(block).toContain('command claude --teammate-mode tmux "$@"');
    expect(block).toContain('${CLAUDE_CONFIG_DIR:-$HOME/.claude}/team8-herdr/shim');
    expect(() => execFileSync('bash', ['-n'], { input: block })).not.toThrow();
  });

  describe('the setup command writing the claude() function into an rc file', () => {
    const setup = () => readFileSync(path.join(HERDR, 'commands/setup.md'), 'utf8');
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
