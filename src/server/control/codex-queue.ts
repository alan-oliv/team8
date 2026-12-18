import { execFile } from 'node:child_process';

export type RunCommand = (
  cmd: string,
  args: string[],
  opts: { cwd: string; timeoutMs: number },
) => Promise<{ code: number; stderr: string }>;

export const CODEX_QUEUE_TIMEOUT_MS = 10_000;

// No shell: the text is the operator's and goes to Codex as one argument.
const runExecFile: RunCommand = (cmd, args, opts) =>
  new Promise((resolve) => {
    execFile(cmd, args, { cwd: opts.cwd, timeout: opts.timeoutMs }, (err, _stdout, stderr) => {
      if (!err) return resolve({ code: 0, stderr });
      const code = (err as { code?: unknown }).code;
      resolve({ code: typeof code === 'number' ? code : 1, stderr: stderr || err.message });
    });
  });

/** Starts a turn on a live Codex session with `text` as the user's prompt. */
export async function queueCodexPrompt(
  session: { id: string; cwd: string },
  text: string,
  run: RunCommand = runExecFile,
  bin = 'codex',
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { code, stderr } = await run(bin, ['queue', `--thread=${session.id}`, `--message=${text}`], {
    cwd: session.cwd,
    timeoutMs: CODEX_QUEUE_TIMEOUT_MS,
  });
  if (code === 0) return { ok: true };
  const first = stderr.split('\n').map((l) => l.trim()).find((l) => l !== '');
  return { ok: false, message: first ?? `codex queue exited with ${code}` };
}
