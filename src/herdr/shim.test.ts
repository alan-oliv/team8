import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SHIM_DIR = fileURLToPath(new URL('../../plugin-herdr/shim', import.meta.url));
const SWARM = ['-L', 'claude-swarm-4242'];
const NEW_SESSION = [...SWARM, 'new-session', '-d', '-s', 'claude-swarm', '-n', 'swarm-view', '-P', '-F', '#{pane_id}', '--', 'cat'];
const LIST_PANES = [...SWARM, 'list-panes', '-t', 'claude-swarm:swarm-view', '-F', '#{pane_id}'];
const HAS_SESSION = [...SWARM, 'has-session', '-t', 'claude-swarm'];
const LAUNCH =
  'cd /work && env CLAUDECODE=1 /usr/local/bin/claude --agent-id charlie@session-cf763026 --agent-name charlie --team-name session-cf763026 --model haiku';

// Logs every call; answers a pane split with the next pane id, as herdr does.
const HERDR_STUB = `#!/bin/bash
echo "$*" >> "$HERDR_STUB_LOG"
[ "\${HERDR_STUB_FAIL:-}" = 1 ] && exit 1
if [ "$1 $2" = "pane split" ]; then
  n=$(( $(cat "$HERDR_STUB_LOG.n" 2>/dev/null || echo 1) + 1 ))
  echo "$n" > "$HERDR_STUB_LOG.n"
  echo "{\\"result\\":{\\"pane\\":{\\"pane_id\\":\\"w1:p$n\\"}}}"
fi
`;

let tmp = '';
let shim = ''; // a link to the shim folder, as the session-start script makes one
let realDir = ''; // holds a stand-in for the real tmux
let herdrLog = '';

beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'shim-')));
  shim = path.join(tmp, 'link', 'shim');
  realDir = path.join(tmp, 'real');
  herdrLog = path.join(tmp, 'herdr.log');
  await fs.mkdir(path.dirname(shim));
  await fs.symlink(SHIM_DIR, shim);
  await fs.mkdir(realDir);
  await fs.writeFile(path.join(realDir, 'tmux'), '#!/bin/sh\necho "real tmux: $*"\n', { mode: 0o755 });
  await fs.writeFile(path.join(tmp, 'herdr'), HERDR_STUB, { mode: 0o755 });
});

afterEach(() => fs.rm(tmp, { recursive: true, force: true }));

/** The lead's herdr pane: the stub herdr, and a PATH whose first entry is the shim link. */
const inHerdr = (): Record<string, string> => ({
  HERDR_ENV: '1',
  HERDR_PANE_ID: 'w1:p1',
  HERDR_BIN_PATH: path.join(tmp, 'herdr'),
  HERDR_STUB_LOG: herdrLog,
  TMPDIR: tmp,
  PATH: `${shim}:${realDir}:${process.env.PATH}`,
});

function tmux(args: string[], env: Record<string, string> = inHerdr()): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(path.join(shim, 'tmux'), args, { env, cwd: tmp }, (err, stdout, stderr) =>
      resolve({ code: (err as { code?: number } | null)?.code ?? 0, stdout: stdout.trim(), stderr: stderr.trim() }),
    );
  });
}

const herdrCalls = async () => (await fs.readFile(herdrLog, 'utf8').catch(() => '')).split('\n').filter(Boolean);

describe('plugin-herdr/shim/tmux', () => {
  it('answers the version check itself', async () => {
    expect(await tmux(['-V'])).toMatchObject({ code: 0, stdout: 'tmux 3.5a' });
    expect(await herdrCalls()).toEqual([]);
  });

  it('opens the first teammate to the right of the lead', async () => {
    expect((await tmux(HAS_SESSION)).code).toBe(1);
    expect(await tmux(NEW_SESSION)).toMatchObject({ code: 0, stdout: '%1002' });
    expect((await herdrCalls())[0]).toMatch(/^pane split w1:p1 --direction right --cwd \S+ --no-focus$/);
    expect((await tmux(HAS_SESSION)).code).toBe(0);
    expect((await tmux(LIST_PANES)).stdout).toBe('%1002');
    expect((await tmux([...SWARM, 'list-windows', '-t', 'claude-swarm', '-F', '#{window_name}'])).stdout).toBe('swarm-view');
  });

  it('names the pane, starts the teammate from a script that names it to its hooks, then names the herdr agent', async () => {
    await tmux(NEW_SESSION);
    await tmux([...SWARM, 'select-pane', '-t', '%1002', '-T', 'Charlie']);
    expect((await tmux([...SWARM, 'respawn-pane', '-k', '-t', '%1002', '--', LAUNCH])).code).toBe(0);
    const script = path.join(tmp, 'team8-herdr', 'claude-swarm-4242', 'run.1002.sh');
    expect(await fs.readFile(script, 'utf8')).toBe(`export TEAM8_TEAMMATE='charlie@session-cf763026'\n${LAUNCH}\n`);
    await expect.poll(herdrCalls, { timeout: 5000 }).toContain('agent rename w1:p2 charlie');
    const calls = await herdrCalls();
    expect(calls).toContain('pane rename w1:p2 Charlie');
    expect(calls).toContain(`pane run w1:p2 sh '${script}'`);
  });

  it('splits the oldest teammate pane for each later teammate, whatever pane Claude Code names', async () => {
    const add = (target: string) => tmux([...SWARM, 'split-window', '-d', '-t', target, '-v', '-P', '-F', '#{pane_id}', '--', 'cat']);
    await tmux(NEW_SESSION);
    expect((await add('%1002')).stdout).toBe('%1003');
    expect((await add('%1003')).stdout).toBe('%1004');
    expect((await add('%1004')).stdout).toBe('%1005');
    const splits = (await herdrCalls()).filter((c) => c.startsWith('pane split')).map((c) => c.split(' ').slice(2, 5).join(' '));
    expect(splits).toEqual(['w1:p1 --direction right', 'w1:p2 --direction down', 'w1:p2 --direction down', 'w1:p3 --direction down']);
    expect((await tmux(LIST_PANES)).stdout.split('\n')).toEqual(['%1002', '%1004', '%1003', '%1005']);
  });

  it('closes a pane on kill-pane and forgets it', async () => {
    await tmux(NEW_SESSION);
    await tmux([...SWARM, 'split-window', '-d', '-t', '%1002', '-v', '-P', '-F', '#{pane_id}', '--', 'cat']);
    expect((await tmux([...SWARM, 'kill-pane', '-t', '%1002'])).code).toBe(0);
    expect(await herdrCalls()).toContain('pane close w1:p2');
    expect((await tmux(LIST_PANES)).stdout).toBe('%1003');
    expect((await tmux([...SWARM, 'kill-pane', '-t', '%1003'])).code).toBe(0);
    await expect(fs.stat(path.join(tmp, 'team8-herdr', 'claude-swarm-4242'))).rejects.toThrow();
    expect((await tmux(HAS_SESSION)).code).toBe(1);
  });

  it('keeps its state private to the person running it', async () => {
    await tmux(NEW_SESSION);
    await tmux([...SWARM, 'respawn-pane', '-k', '-t', '%1002', '--', LAUNCH]);
    const dir = path.join(tmp, 'team8-herdr', 'claude-swarm-4242');
    for (const p of [dir, path.join(dir, 'run.1002.sh')]) expect((await fs.stat(p)).mode & 0o077, p).toBe(0);
  });

  it('fails when herdr fails, and opens no session', async () => {
    expect((await tmux(NEW_SESSION, { ...inHerdr(), HERDR_STUB_FAIL: '1' })).code).not.toBe(0);
    expect((await tmux(HAS_SESSION)).code).toBe(1);
  });

  it('does nothing for the styling and layout calls', async () => {
    const calls = [
      ['set-option', '-p', '-t', '%1002', 'pane-border-style', 'fg=blue'],
      ['select-layout', '-t', 'claude-swarm:swarm-view', 'tiled'],
      ['resize-pane', '-t', '%1002', '-x', '30%'],
    ];
    for (const args of calls) expect((await tmux([...SWARM, ...args])).code).toBe(0);
    expect(await herdrCalls()).toEqual([]);
  });

  it('refuses a team call it does not know, naming the Claude Code version it was written for', async () => {
    const run = await tmux([...SWARM, 'rename-window', 'x']);
    expect(run.code).toBe(1);
    expect(run.stderr).toBe("team8-herdr shim: unsupported tmux call 'rename-window' (written for Claude Code 2.1.322)");
  });

  it('refuses to act without a herdr context', async () => {
    const run = await tmux(HAS_SESSION, { TMPDIR: tmp, PATH: `${shim}:${process.env.PATH}` });
    expect(run).toMatchObject({ code: 1, stderr: 'team8-herdr shim: not inside herdr' });
    expect(await herdrCalls()).toEqual([]);
  });

  it('hands every other call to the real tmux', async () => {
    expect((await tmux(['ls'])).stdout).toBe('real tmux: ls');
    expect((await tmux(['-L', 'mine', 'attach'])).stdout).toBe('real tmux: -L mine attach');
    expect(await herdrCalls()).toEqual([]);
  });

  it('says so when there is no real tmux to hand the call to', async () => {
    const empty = path.join(tmp, 'empty');
    await fs.mkdir(empty);
    expect(await tmux(['ls'], { PATH: `${shim}:${empty}` })).toMatchObject({ code: 1, stderr: 'tmux is not installed' });
  });
});
