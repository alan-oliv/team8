import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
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
  await new Promise((r) => (server ? server.close(() => r(undefined)) : r(undefined)));
  server = undefined;
  await fs.rm(claudeDir, { recursive: true, force: true });
});

/** A stand-in console: answers /health and records what is posted to /hook. */
async function listen(answer: string): Promise<number> {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d: Buffer) => (body += d.toString()));
    req.on('end', () => {
      if (req.url === '/hook') received.push(body);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(req.url === '/hook' ? answer : '{"ok":true}');
    });
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
  return (server.address() as AddressInfo).port;
}

function run(payload: unknown, port: number, timeout = '5'): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = execFile(
      SCRIPT,
      [timeout],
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

  it('posts a SessionStart too, once the console is up', async () => {
    const port = await listen('{}');
    await run({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, port, '10');
    expect(received).toHaveLength(1);
  });
});
