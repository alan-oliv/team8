import { describe, expect, it } from 'vitest';
import { CODEX_QUEUE_TIMEOUT_MS, queueCodexPrompt, type RunCommand } from './codex-queue';

const session = { id: '01a27f4e-394b-7e22-9f96-c40f9dc7dbcb', cwd: '/work/shop' };

describe('queueCodexPrompt', () => {
  it('runs codex queue for the session, in its folder, with the text as one argument', async () => {
    const calls: Array<{ cmd: string; args: string[]; opts: { cwd: string; timeoutMs: number } }> = [];
    const run: RunCommand = async (cmd, args, opts) => {
      calls.push({ cmd, args, opts });
      return { code: 0, stderr: '' };
    };
    expect(await queueCodexPrompt(session, '--help; rm -rf "$HOME"\nsecond line', run)).toEqual({ ok: true });
    expect(calls).toEqual([
      {
        cmd: 'codex',
        // `--message=` form: a text that starts with a dash is still the value, never a flag.
        args: ['queue', `--thread=${session.id}`, '--message=--help; rm -rf "$HOME"\nsecond line'],
        opts: { cwd: '/work/shop', timeoutMs: CODEX_QUEUE_TIMEOUT_MS },
      },
    ]);
  });

  it('reports the first line Codex wrote when it fails', async () => {
    const run: RunCommand = async () => ({ code: 2, stderr: '\nerror: no session with that id\nusage: codex queue …\n' });
    expect(await queueCodexPrompt(session, 'hi', run)).toEqual({ ok: false, message: 'error: no session with that id' });
  });

  it('says so when Codex fails without a word', async () => {
    const run: RunCommand = async () => ({ code: 1, stderr: '' });
    expect(await queueCodexPrompt(session, 'hi', run)).toEqual({ ok: false, message: 'codex queue exited with 1' });
  });

  it('reports a missing binary as a failure, not a throw', async () => {
    const out = await queueCodexPrompt({ id: session.id, cwd: process.cwd() }, 'hi', undefined, 'codex-binary-that-does-not-exist');
    expect(out.ok).toBe(false);
  });
});
