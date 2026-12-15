import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('../../plugin-herdr/bin/herdr-session.sh', import.meta.url));

let home = '';
let link = '';

beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'herdr-session-'));
  link = path.join(home, 'team8-herdr', 'shim');
});

afterEach(() => fs.rm(home, { recursive: true, force: true }));

// The environment is built from nothing, so a test run inside herdr or inside a pane teammate reads the same.
function run(env: Record<string, string>): Promise<{ code: number; stdout: string }> {
  return new Promise((resolve) => {
    execFile(SCRIPT, [], { env: { PATH: process.env.PATH ?? '', CLAUDE_CONFIG_DIR: home, ...env } }, (err, stdout) =>
      resolve({ code: (err as { code?: number } | null)?.code ?? 0, stdout: stdout.trim() }),
    );
  });
}

describe('plugin-herdr/bin/herdr-session.sh', () => {
  it('points the shim link at this plugin version, replacing an older one', async () => {
    expect(await run({ CLAUDE_PLUGIN_ROOT: '/plugins/team8-herdr/1.0.82' })).toEqual({ code: 0, stdout: '' });
    expect(await fs.readlink(link)).toBe('/plugins/team8-herdr/1.0.82/shim');
    await run({ CLAUDE_PLUGIN_ROOT: '/plugins/team8-herdr/1.0.83' });
    expect(await fs.readlink(link)).toBe('/plugins/team8-herdr/1.0.83/shim');
  });

  it('tells a lead inside herdr that was not started through the claude() function', async () => {
    const { code, stdout } = await run({ CLAUDE_PLUGIN_ROOT: '/p', HERDR_ENV: '1' });
    expect(code).toBe(0);
    const out = JSON.parse(stdout);
    expect(out.systemMessage).toContain('/team8:setup');
    expect(out.hookSpecificOutput.additionalContext).toContain('/team8:setup');
  });

  it('says nothing to a lead that has the shim on its PATH', async () => {
    const out = await run({ CLAUDE_PLUGIN_ROOT: '/p', HERDR_ENV: '1', PATH: `${link}:${process.env.PATH}` });
    expect(out).toEqual({ code: 0, stdout: '' });
  });

  it('says nothing to a pane teammate, which runs without the shim by design', async () => {
    const out = await run({ CLAUDE_PLUGIN_ROOT: '/p', HERDR_ENV: '1', TEAM8_TEAMMATE: 'delta@session-c96d3e91' });
    expect(out).toEqual({ code: 0, stdout: '' });
  });

  it('says nothing outside herdr', async () => {
    expect(await run({ CLAUDE_PLUGIN_ROOT: '/p' })).toEqual({ code: 0, stdout: '' });
  });

  it('exits 0 and links nothing when the plugin root is unknown', async () => {
    expect((await run({})).code).toBe(0);
    await expect(fs.readlink(link)).rejects.toThrow();
  });
});
