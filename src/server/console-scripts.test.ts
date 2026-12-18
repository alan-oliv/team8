import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFile, spawn } from 'node:child_process';
import { promises as fs, readFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../../plugin/bin/', import.meta.url));
const FAKE = fileURLToPath(new URL('../../fixtures/fake-console/server.cjs', import.meta.url));

let claudeDir = '';
let root = '';
let port = 0;

async function freePort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const { port: p } = srv.address() as net.AddressInfo;
  await new Promise((r) => srv.close(r));
  return p;
}

beforeEach(async () => {
  claudeDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scripts-home-'));
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'scripts-root-'));
  await fs.mkdir(path.join(root, 'dist', 'server'), { recursive: true });
  await fs.copyFile(FAKE, path.join(root, 'dist', 'server', 'index.js'));
  port = await freePort();
  await fake({});
});

afterEach(async () => {
  await new Promise((r) => execFile('pkill', ['-f', `dist/server/index.js --port ${port}`], r));
  await fs.rm(claudeDir, { recursive: true, force: true });
  await fs.rm(root, { recursive: true, force: true });
});

/** What the stand-in reports, and the version the scripts' own plugin root carries. */
async function fake(opts: { status?: number; health?: Record<string, unknown>; plugin?: string }) {
  await fs.writeFile(path.join(root, 'fake.json'), JSON.stringify({ status: opts.status, health: opts.health ?? {} }));
  await fs.mkdir(path.join(root, '.claude-plugin'), { recursive: true });
  await fs.writeFile(path.join(root, '.claude-plugin', 'plugin.json'), JSON.stringify({ version: opts.plugin ?? '1.0.44' }));
}

async function record(watching: unknown, forPort = port) {
  await fs.mkdir(path.join(claudeDir, 'team8'), { recursive: true });
  await fs.writeFile(
    path.join(claudeDir, 'team8', `console-${forPort}.json`),
    JSON.stringify({ pid: 1, port: forPort, version: '1.0.44', watching }),
  );
}

function script(
  name: string,
  args: string[] = [],
  stdin = '',
  env: Record<string, string> = {},
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = execFile(
      path.join(BIN, name),
      args,
      {
        env: {
          ...process.env,
          CLAUDE_CONFIG_DIR: claudeDir,
          OCTO_PORT: String(port),
          OCTO_ROOT: root,
          CLAUDE_PLUGIN_ROOT: root,
          HERDR_ENV: '',
          TEAM8_TEAMMATE: '',
          ...env,
        },
      },
      (err, stdout, stderr) => resolve({ code: (err as { code?: number } | null)?.code ?? 0, stdout, stderr }),
    );
    // A script that exits without reading stdin closes the pipe under this write; that EPIPE is not a failure.
    child.stdin!.on('error', () => {});
    child.stdin!.end(stdin);
  });
}

/** Starts the stand-in the way a real console runs, and waits until it answers. */
async function startRunning(): Promise<void> {
  spawn(process.execPath, [path.join(root, 'dist', 'server', 'index.js'), '--port', String(port)], {
    detached: true,
    stdio: 'ignore',
  }).unref();
  await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/health`).catch(() => null)) !== null, 3000);
}

async function lines(file: string): Promise<string[]> {
  try {
    return (await fs.readFile(path.join(root, file), 'utf8')).split('\n').filter(Boolean);
  } catch {
    return [];
  }
}
const starts = () => lines('starts.log');
const posts = () => lines('posts.log');

async function waitFor(pred: () => Promise<boolean>, ms: number): Promise<boolean> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await pred()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return pred();
}

describe('console-restart.sh', () => {
  it('brings a console that died back on the watch it recorded, silently', async () => {
    await record({ kind: 'session', id: 'session-one' });

    const run = await script('console-restart.sh');

    expect(run).toEqual({ code: 0, stdout: '', stderr: '' });
    expect(await waitFor(async () => (await starts()).includes(`--port ${port} --session session-one`), 3000)).toBe(true);
  });

  it('restores a held team the same way', async () => {
    await record({ kind: 'team', name: 'session-abc' });

    await script('console-restart.sh');

    expect(await waitFor(async () => (await starts()).includes(`--port ${port} --team session-abc`), 3000)).toBe(true);
  });

  it('leaves a console that is still starting alone', async () => {
    await fake({ status: 503 });
    await record({ kind: 'auto' });
    await startRunning();

    const run = await script('console-restart.sh');
    await new Promise((r) => setTimeout(r, 500));

    expect(run).toEqual({ code: 0, stdout: '', stderr: '' });
    expect(await starts()).toHaveLength(1);
  });

  it('never starts a console that has never run on this machine', async () => {
    const run = await script('console-restart.sh');
    await new Promise((r) => setTimeout(r, 500));

    expect(run).toEqual({ code: 0, stdout: '', stderr: '' });
    expect(await starts()).toEqual([]);
  });

  it('does nothing in herdr mode', async () => {
    await record({ kind: 'auto' });
    const out = await script('console-restart.sh', [], '', { TEAM8_TEAMMATE: 'delta@session-c96d3e91' });
    expect(out).toEqual({ code: 0, stdout: '', stderr: '' });
    await new Promise((r) => setTimeout(r, 300));
    expect(await starts()).toEqual([]);
  });

  it("ignores a record left by a console on a different port", async () => {
    await record({ kind: 'session', id: 'session-one' }, port + 1);

    const run = await script('console-restart.sh');
    await new Promise((r) => setTimeout(r, 500));

    expect(run).toEqual({ code: 0, stdout: '', stderr: '' });
    expect(await starts()).toEqual([]);
  });
});

describe('console-hint.sh', () => {
  const systemMessage = (stdout: string) => (JSON.parse(stdout) as { systemMessage: string }).systemMessage;

  it('replaces a console running an older build, on the watch it recorded', async () => {
    await fake({ health: { version: '1.0.43', build: 'installed' }, plugin: '1.0.44' });
    await record({ kind: 'session', id: 'session-one' });
    await startRunning();

    const run = await script('console-hint.sh', [], '{}');

    expect(run.code).toBe(0);
    expect(systemMessage(run.stdout)).toContain('1.0.44');
    expect(await waitFor(async () => (await starts())[1] === `--port ${port} --session session-one`, 3000)).toBe(true);
  });

  it('replaces a console from before builds reported themselves', async () => {
    await fake({ health: {}, plugin: '1.0.44' });
    await record({ kind: 'auto' });
    await startRunning();

    await script('console-hint.sh', [], '{}');

    expect(await waitFor(async () => (await starts()).length === 2, 3000)).toBe(true);
  });

  it('leaves a console of the same or a newer build alone', async () => {
    for (const version of ['1.0.44', '1.0.45']) {
      await fake({ health: { version, build: 'installed' }, plugin: '1.0.44' });
      await startRunning();

      const run = await script('console-hint.sh', [], '{}');

      expect(run.stdout).toBe('');
      await new Promise((r) => setTimeout(r, 300));
      expect(await starts()).toHaveLength(1);
      await new Promise((r) => execFile('pkill', ['-f', `dist/server/index.js --port ${port}`], r));
      await fs.rm(path.join(root, 'starts.log'), { force: true });
      await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/health`).catch(() => null)) === null, 3000);
    }
  });

  it('never replaces a dev console, or one still starting', async () => {
    await fake({ health: { version: '1.0.1', build: 'dev' }, plugin: '1.0.44' });
    await startRunning();
    await script('console-hint.sh', [], '{}');
    await new Promise((r) => setTimeout(r, 300));
    expect(await starts()).toHaveLength(1);
  });

  it('leaves a console that is still starting alone', async () => {
    await fake({ status: 503, plugin: '1.0.44' });
    await startRunning();
    await script('console-hint.sh', [], '{}');
    await new Promise((r) => setTimeout(r, 300));
    expect(await starts()).toHaveLength(1);
  });

  it('does nothing in herdr mode', async () => {
    await fake({ health: { version: '1.0.43', build: 'installed' }, plugin: '1.0.44' });
    await record({ kind: 'auto' });
    await startRunning();
    const run = await script('console-hint.sh', [], '{}', { TEAM8_TEAMMATE: 'delta@session-c96d3e91' });
    expect(run).toEqual({ code: 0, stdout: '', stderr: '' });
    await new Promise((r) => setTimeout(r, 300));
    expect(await starts()).toHaveLength(1);
  });

  it('never starts a console that is not running', async () => {
    const run = await script('console-hint.sh', [], '{}');
    await new Promise((r) => setTimeout(r, 300));

    expect(run.code).toBe(0);
    expect(run.stdout).toBe('');
    expect(await starts()).toEqual([]);
  });
  describe('after a resume', () => {
    const lead = 'abcdef12-3456-7890-abcd-ef1234567890';
    const start = (source: string) => JSON.stringify({ hook_event_name: 'SessionStart', source, session_id: lead });
    const ledATeam = async () => {
      await fs.mkdir(path.join(claudeDir, 'teams', 'session-abcdef12'), { recursive: true });
      await fs.writeFile(path.join(claudeDir, 'teams', 'session-abcdef12', 'config.json'), '{}');
    };
    const hint = (stdout: string) =>
      (JSON.parse(stdout) as { hookSpecificOutput?: { hookEventName: string; additionalContext: string } })
        .hookSpecificOutput;

    it('tells a resumed lead its teammates are gone', async () => {
      await ledATeam();
      const run = await script('console-hint.sh', [], start('resume'));
      expect(run.code).toBe(0);
      expect(hint(run.stdout)?.hookEventName).toBe('SessionStart');
      expect(hint(run.stdout)?.additionalContext).toContain('TaskList');
    });

    it('says nothing to a resumed session that led no team', async () => {
      const run = await script('console-hint.sh', [], start('resume'));
      expect(run.stdout).toBe('');
    });

    it('says nothing on a fresh start, team or not', async () => {
      await ledATeam();
      const run = await script('console-hint.sh', [], start('startup'));
      expect(run.stdout).toBe('');
    });

    it('keeps the upgrade notice beside the hint', async () => {
      await fake({ health: { version: '1.0.43', build: 'installed' }, plugin: '1.0.44' });
      await record({ kind: 'session', id: 'session-one' });
      await startRunning();
      await ledATeam();
      const run = await script('console-hint.sh', [], start('resume'));
      const out = JSON.parse(run.stdout) as { systemMessage: string; hookSpecificOutput: { additionalContext: string } };
      expect(out.systemMessage).toContain('1.0.44');
      expect(out.hookSpecificOutput.additionalContext).toContain('TaskList');
    });
  });
});

describe('console-post.sh', () => {
  const shim = () => path.join(claudeDir, 'team8-herdr', 'shim');
  const lead = () => ({ HERDR_ENV: '1', PATH: `${shim()}:${process.env.PATH}` });

  it('posts the event to the console and prints its answer', async () => {
    await startRunning();
    const out = await script('console-post.sh', ['5'], '{}');
    expect(out.code).toBe(0);
    expect(out.stderr).toBe('');
    expect(await posts()).toContain('/hook');
  });

  it('still posts inside herdr when the session was not started through the claude() function', async () => {
    await startRunning();
    await script('console-post.sh', ['5'], '{}', { HERDR_ENV: '1' });
    expect(await posts()).toContain('/hook');
  });

  it('posts nothing for a lead started through the claude() function inside herdr', async () => {
    await startRunning();
    expect(await script('console-post.sh', ['5'], '{}', lead())).toEqual({ code: 0, stdout: '', stderr: '' });
    expect(await posts()).not.toContain('/hook');
  });

  it('posts nothing for a pane teammate', async () => {
    await startRunning();
    const out = await script('console-post.sh', ['5'], '{}', { TEAM8_TEAMMATE: 'delta@session-c96d3e91' });
    expect(out).toEqual({ code: 0, stdout: '', stderr: '' });
    expect(await posts()).not.toContain('/hook');
  });

  it('brings a crashed console back when nothing is listening', async () => {
    await record({ kind: 'auto' });
    const out = await script('console-post.sh', ['5'], '{}');
    expect(out.code).toBe(0);
    expect(out.stderr).toBe('');
    expect(await waitFor(async () => (await starts()).length === 1, 3000)).toBe(true);
  });

  it('leaves a crashed console down in herdr mode', async () => {
    await record({ kind: 'auto' });
    await script('console-post.sh', ['5'], '{}', lead());
    await new Promise((r) => setTimeout(r, 300));
    expect(await starts()).toEqual([]);
  });
});

describe('the subagentStatusLine command the plugin ships', () => {
  const shipped = JSON.parse(readFileSync(new URL('../../plugin/settings.json', import.meta.url), 'utf8')).subagentStatusLine.command as string;
  const run = (env: Record<string, string>) =>
    new Promise<string>((resolve) => {
      const child = execFile('sh', ['-c', shipped.replace(':4823/', `:${port}/`)],
        { env: { ...process.env, CLAUDE_CONFIG_DIR: claudeDir, HERDR_ENV: '', TEAM8_TEAMMATE: '', ...env } },
        (_err, stdout) => resolve(stdout));
      child.stdin!.on('error', () => {});
      child.stdin!.end('{}');
    });
  const shim = () => path.join(claudeDir, 'team8-herdr', 'shim');

  it('posts to the console and prints nothing', async () => {
    await startRunning();
    expect(await run({})).toBe('');
    expect(await posts()).toContain('/substatus');
  });

  it('still posts inside herdr without the claude() function', async () => {
    await startRunning();
    await run({ HERDR_ENV: '1' });
    expect(await posts()).toContain('/substatus');
  });

  it('posts nothing in herdr mode, as a lead or as a pane teammate', async () => {
    await startRunning();
    expect(await run({ HERDR_ENV: '1', PATH: `${shim()}:${process.env.PATH}` })).toBe('');
    expect(await run({ TEAM8_TEAMMATE: 'delta@session-c96d3e91' })).toBe('');
    expect(await posts()).not.toContain('/substatus');
  });
});

describe('task-gate.sh', () => {
  // TEAM8_TEAMMATE is pinned empty: this suite may itself run inside a pane teammate, which carries one.
  const gate = (payload: unknown, env: Record<string, string> = {}) =>
    script('task-gate.sh', [], JSON.stringify(payload), { TEAM8_TEAMMATE: '', ...env });
  const create = (metadata?: Record<string, unknown>) => ({
    tool_name: 'TaskCreate',
    tool_input: { subject: 's', description: 'd', ...(metadata ? { metadata } : {}) },
  });
  const complete = (opts: { agentId?: string; verified?: string }) => ({
    tool_name: 'TaskUpdate',
    ...(opts.agentId ? { agent_id: opts.agentId } : {}),
    tool_input: { taskId: '3', status: 'completed', ...(opts.verified ? { metadata: { verified: opts.verified } } : {}) },
  });

  it('passes a task that carries none of the four keys — a todo list, not a team8 task', async () => {
    expect((await gate(create())).code).toBe(0);
  });

  it('refuses a team8 task missing some of its four keys, naming them', async () => {
    const run = await gate(create({ model: 'sonnet', effort: 'medium' }));
    expect(run.code).toBe(2);
    expect(run.stderr).toContain('complexity, why');
  });

  it('passes a team8 task with all four keys', async () => {
    const run = await gate(create({ complexity: 'standard', model: 'sonnet', effort: 'medium', why: 'one layer' }));
    expect(run.code).toBe(0);
  });

  it("refuses a teammate's completion without verified in the same call", async () => {
    const run = await gate(complete({ agentId: 'track-a@session-1' }));
    expect(run.code).toBe(2);
    expect(run.stderr).toContain('#3');
    expect(run.stderr).toContain('verified');
  });

  it("passes a teammate's completion that carries verified", async () => {
    const run = await gate(complete({ agentId: 'track-a@session-1', verified: 'npx vitest run → 12 passed' }));
    expect(run.code).toBe(0);
  });

  it('refuses a completion from a 2.1.296 teammate id, passes a plain subagent', async () => {
    expect((await gate(complete({ agentId: 'atrack-a-0123456789abcdef' }))).code).toBe(2);
    expect((await gate(complete({ agentId: 'a0123456789abcdef' }))).code).toBe(0);
  });

  it("refuses a pane teammate's completion without verified: no agent_id, named by TEAM8_TEAMMATE", async () => {
    const run = await gate(complete({}), { TEAM8_TEAMMATE: 'delta@session-c96d3e91' });
    expect(run.code).toBe(2);
    expect(run.stderr).toContain('#3');
    expect(run.stderr).toContain('verified');
  });

  it("passes a pane teammate's completion that carries verified", async () => {
    const run = await gate(complete({ verified: 'npx vitest run → 12 passed' }), { TEAM8_TEAMMATE: 'delta@session-c96d3e91' });
    expect(run.code).toBe(0);
  });

  it("passes a plain subagent of a pane teammate: its own agent_id wins over TEAM8_TEAMMATE", async () => {
    const run = await gate(complete({ agentId: 'a0123456789abcdef' }), { TEAM8_TEAMMATE: 'delta@session-c96d3e91' });
    expect(run.code).toBe(0);
  });

  it('passes everything when jq is missing', async () => {
    // A PATH holding cat and nothing else: /bin alone still finds jq where it
    // links to /usr/bin, as on the Ubuntu CI runners.
    const bin = path.join(root, 'bin-without-jq');
    await fs.mkdir(bin);
    await fs.symlink('/bin/cat', path.join(bin, 'cat'));
    const run = await script('task-gate.sh', [], JSON.stringify(create({ model: 'sonnet' })), { PATH: bin });
    expect(run.code).toBe(0);
  });

  it("passes the lead's own completion", async () => {
    expect((await gate(complete({}))).code).toBe(0);
  });

  it('passes any other TaskUpdate', async () => {
    const run = await gate({ tool_name: 'TaskUpdate', agent_id: 'a', tool_input: { taskId: '3', metadata: { progress: 50 } } });
    expect(run.code).toBe(0);
  });

  it('passes input it cannot read', async () => {
    expect((await script('task-gate.sh', [], 'not json')).code).toBe(0);
    expect((await script('task-gate.sh', [], '')).code).toBe(0);
  });
});

describe('console-open.sh', () => {
  const opener = async () => {
    const file = path.join(root, 'open.sh');
    await fs.writeFile(file, `#!/bin/sh\necho "$1" >> ${JSON.stringify(path.join(root, 'opened.log'))}\n`, { mode: 0o755 });
    return { OCTO_OPEN: file };
  };
  const url = (id: string) => `http://127.0.0.1:${port}/s/${id}`;
  const lastLine = (s: string) => s.trim().split('\n').at(-1);

  it('switches a running console of the same build to this session, without a restart', async () => {
    await fake({ health: { version: '1.0.44', build: 'installed', tabs: 1 }, plugin: '1.0.44' });
    await startRunning();

    const run = await script('console-open.sh', ['session-two'], '', await opener());

    expect(run.code).toBe(0);
    expect(lastLine(run.stdout)).toBe(url('session-two'));
    expect(await posts()).toContain('/api/select-session/session-two');
    expect(await starts()).toHaveLength(1);
    expect(await lines('opened.log')).toEqual([]);
  });

  it('replaces an older console with this build, started on this session', async () => {
    await fake({ health: { version: '1.0.43', build: 'installed', tabs: 1 }, plugin: '1.0.44' });
    await startRunning();

    const run = await script('console-open.sh', ['session-two'], '', await opener());

    expect(run.code).toBe(0);
    expect((await starts())[1]).toBe(`--port ${port} --session session-two`);
  });

  it('starts one on this session when none runs, and opens a tab when none is open', async () => {
    const run = await script('console-open.sh', ['session-two'], '', await opener());

    expect(run.code).toBe(0);
    expect(await starts()).toEqual([`--port ${port} --session session-two`]);
    expect(await lines('opened.log')).toEqual([url('session-two')]);
  });

  it('never replaces a dev console, only switches it', async () => {
    await fake({ health: { version: '1.0.1', build: 'dev', tabs: 1 }, plugin: '1.0.44' });
    await startRunning();

    await script('console-open.sh', ['session-two'], '', await opener());

    expect(await starts()).toHaveLength(1);
    expect(await posts()).toContain('/api/select-session/session-two');
  });

  it('leaves a newer console running and only switches it', async () => {
    await fake({ health: { version: '1.0.45', build: 'installed', tabs: 1 }, plugin: '1.0.44' });
    await startRunning();

    const run = await script('console-open.sh', ['session-two'], '', await opener());

    expect(run.code).toBe(0);
    expect(await starts()).toHaveLength(1);
    expect(await posts()).toContain('/api/select-session/session-two');
  });

  it('refuses a session id that was never substituted', async () => {
    const run = await script('console-open.sh', ['${CLAUDE_SESSION_ID}']);

    expect(run.code).toBe(1);
    expect(run.stderr).toContain('not substituted');
    expect(await starts()).toEqual([]);
  });

  // The script exits before reading stdin; the helper must not let the pipe's EPIPE escape as an unhandled error.
  it('resolves when the script exits without reading a stdin larger than the pipe holds', async () => {
    const run = await script('console-open.sh', ['${CLAUDE_SESSION_ID}'], 'x'.repeat(1 << 20));

    expect(run.code).toBe(1);
  });
});

describe('agent-gate.sh', () => {
  const agentCall = (opts: { name?: string; type?: string; isolation?: string; session?: string }) => ({
    tool_name: 'Agent',
    session_id: opts.session ?? 'session-one',
    tool_input: {
      prompt: 'p',
      ...(opts.name ? { name: opts.name } : {}),
      ...(opts.type ? { subagent_type: opts.type } : {}),
      ...(opts.isolation ? { isolation: opts.isolation } : {}),
    },
  });
  const gate = (payload: unknown) => script('agent-gate.sh', [], JSON.stringify(payload));
  const mode = (session = 'session-one') =>
    fs.readFile(path.join(claudeDir, 'team8', `agent-mode-${session}`), 'utf8').then((s) => s.trim(), () => null);

  it("passes a spawn with no name, and a named one that is not team8's, keeping no state", async () => {
    expect((await gate(agentCall({ type: 'team8:executor', isolation: 'worktree' }))).code).toBe(0);
    expect((await gate(agentCall({ name: 'scout', type: 'Explore' }))).code).toBe(0);
    expect(await mode()).toBeNull();
  });

  it("fixes the session's mode on its first named team8 spawn", async () => {
    expect((await gate(agentCall({ name: 'app', type: 'team8:executor-high', isolation: 'worktree' }))).code).toBe(0);
    expect(await mode()).toBe('subagents');
  });

  it('refuses a reviewer spawned without the flag in a subagents session, naming it and the fix', async () => {
    await gate(agentCall({ name: 'app', type: 'team8:executor-high', isolation: 'worktree' }));
    const run = await gate(agentCall({ name: 'review-app-1', type: 'team8:reviewer' }));
    expect(run.code).toBe(2);
    expect(run.stderr).toContain('review-app-1');
    expect(run.stderr).toContain('subagents');
    expect(run.stderr).toContain('isolation: "worktree"');
    expect(await mode()).toBe('subagents');
  });

  it('passes a later spawn whose flag agrees', async () => {
    await gate(agentCall({ name: 'app', type: 'team8:executor-high', isolation: 'worktree' }));
    expect((await gate(agentCall({ name: 'review-app-1', type: 'team8:reviewer', isolation: 'worktree' }))).code).toBe(0);
  });

  it('refuses the flag in a teammates session the same way', async () => {
    await gate(agentCall({ name: 'gate', type: 'team8:executor' }));
    expect(await mode()).toBe('teammates');
    const run = await gate(agentCall({ name: 'review-gate', type: 'team8:reviewer', isolation: 'worktree' }));
    expect(run.code).toBe(2);
    expect(run.stderr).toContain('teammates');
    expect((await gate(agentCall({ name: 'review-gate', type: 'team8:reviewer' }))).code).toBe(0);
  });

  it('keeps sessions apart', async () => {
    await gate(agentCall({ name: 'app', type: 'team8:executor', isolation: 'worktree' }));
    expect((await gate(agentCall({ name: 'gate', type: 'team8:executor', session: 'session-two' }))).code).toBe(0);
    expect(await mode('session-two')).toBe('teammates');
  });

  it('passes everything when jq is missing, and input it cannot read', async () => {
    const bin = path.join(root, 'bin-without-jq');
    await fs.mkdir(bin);
    await fs.symlink('/bin/cat', path.join(bin, 'cat'));
    await gate(agentCall({ name: 'app', type: 'team8:executor', isolation: 'worktree' }));
    const run = await script('agent-gate.sh', [], JSON.stringify(agentCall({ name: 'r', type: 'team8:reviewer' })), { PATH: bin });
    expect(run.code).toBe(0);
    expect((await script('agent-gate.sh', [], 'not json')).code).toBe(0);
    expect((await script('agent-gate.sh', [], '')).code).toBe(0);
  });
});
