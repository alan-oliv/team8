import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFile } from 'node:child_process';
import { existsSync, promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';

const SCRIPT = fileURLToPath(new URL('../../plugin/bin/codex-hook.sh', import.meta.url));

let claudeDir = '';
let server: http.Server | undefined;
let received: string[] = [];

beforeEach(async () => {
  claudeDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-hook-'));
  received = [];
});
afterEach(async () => {
  server?.closeAllConnections();
  await new Promise((r) => (server ? server.close(() => r(undefined)) : r(undefined)));
  server = undefined;
  await fs.rm(claudeDir, { recursive: true, force: true });
});

/** A stand-in console: answers /health and records what is posted to /hook, and when. */
let hookAt: number[] = [];
async function listen(
  answer: string,
  opts: { status?: number; readyAt?: number; hang?: boolean } = {},
): Promise<number> {
  hookAt = [];
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d: Buffer) => (body += d.toString()));
    req.on('end', () => {
      if (req.url === '/health' && opts.readyAt !== undefined && Date.now() < opts.readyAt) {
        res.writeHead(503, { 'content-type': 'application/json' });
        res.end('{}');
        return;
      }
      if (req.url === '/hook') {
        received.push(body);
        hookAt.push(Date.now());
        if (opts.hang) return;
      }
      res.writeHead(req.url === '/hook' ? (opts.status ?? 200) : 200, { 'content-type': 'application/json' });
      res.end(req.url === '/hook' ? answer : '{"ok":true}');
    });
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
  return (server.address() as AddressInfo).port;
}

function run(
  payload: unknown,
  port: number,
  timeout = '5',
  shell?: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = execFile(
      shell ?? SCRIPT,
      shell ? [SCRIPT, timeout] : [timeout],
      // OCTO_NO_SPAWN: what is under test is the post, never a real console start.
      { env: { ...process.env, CLAUDE_CONFIG_DIR: claudeDir, OCTO_PORT: String(port), OCTO_NO_SPAWN: '1' } },
      (err, stdout, stderr) => resolve({ code: (err as { code?: number } | null)?.code ?? 0, stdout, stderr }),
    );
    child.stdin!.end(JSON.stringify(payload));
  });
}

const freePort = async (): Promise<number> => {
  const port = await listen('{}');
  await new Promise((r) => server!.close(() => r(undefined)));
  server = undefined;
  return port;
};

describe('codex-hook.sh', () => {
  it('posts the payload to the console and prints its answer', async () => {
    const answer = '{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}';
    const port = await listen(answer);
    const payload = { hook_event_name: 'PermissionRequest', session_id: 's1', tool_name: 'Bash' };
    const res = await run(payload, port, '600');
    expect(res.code).toBe(0);
    expect(JSON.parse(res.stdout)).toEqual(JSON.parse(answer));
    expect(received.map((r) => JSON.parse(r))).toEqual([payload]);
  });

  it('prints {} and exits 0 with nothing on stderr when no console answers', async () => {
    const res = await run({ hook_event_name: 'Stop', session_id: 's1' }, await freePort());
    expect(res).toEqual({ code: 0, stdout: '{}\n', stderr: '' });
  });

  it('prints {} when the console answers with nothing', async () => {
    const res = await run({ hook_event_name: 'Stop', session_id: 's1' }, await listen(''));
    expect(res.stdout).toBe('{}\n');
  });

  it('prints {} when the console answers with something that is not JSON', async () => {
    const res = await run({ hook_event_name: 'Stop', session_id: 's1' }, await listen('<html>busy</html>'));
    expect(res).toEqual({ code: 0, stdout: '{}\n', stderr: '' });
  });

  // dash, the /bin/sh of Debian and Ubuntu, fails arithmetic on a word where bash reads 0.
  it.skipIf(!existsSync('/bin/dash'))('keeps its contract under dash when the timeout it is given is not a number', async () => {
    const port = await listen('{"ok":1}');
    const res = await run({ hook_event_name: 'Stop', session_id: 's1' }, port, '5s', '/bin/dash');
    expect(res).toEqual({ code: 0, stdout: '{"ok":1}\n', stderr: '' });
  });

  it('prints {} when the console answers with an error', async () => {
    const res = await run({ hook_event_name: 'Stop', session_id: 's1' }, await listen('{"decision":"block"}', { status: 500 }));
    expect(res).toEqual({ code: 0, stdout: '{}\n', stderr: '' });
  });

  it('waits for a booting console to be ready before it posts the SessionStart', async () => {
    const readyAt = Date.now() + 300;
    const port = await listen('{}', { readyAt });
    await run({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, port, '10');
    expect(hookAt).toHaveLength(1);
    expect(hookAt[0]).toBeGreaterThanOrEqual(readyAt);
  });

  it('ends a SessionStart inside Codex\'s 10 seconds when the console never gets ready', async () => {
    const port = await listen('{}', { readyAt: Infinity, hang: true });
    const started = Date.now();
    const res = await run({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, port, '10');
    expect(Date.now() - started).toBeLessThan(9_500);
    expect(res).toEqual({ code: 0, stdout: '{}\n', stderr: '' });
  }, 15_000);

  it('ends a SessionEnd inside Codex\'s 3 seconds when the console hangs', async () => {
    const port = await listen('{}', { hang: true });
    const started = Date.now();
    const res = await run({ hook_event_name: 'SessionEnd', session_id: 's1' }, port, '2');
    expect(Date.now() - started).toBeLessThan(2_900);
    expect(res.stdout).toBe('{}\n');
  });

  it('posts a SessionStart too, once the console is up', async () => {
    const port = await listen('{}');
    await run({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, port, '10');
    expect(received).toHaveLength(1);
  });
});
