import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { CODEX_QUIET_MS, codexHome, createCodexSessions, isCodexRollout, threadNameOf } from './codex-sessions';

let dir: string;
let root: string;
let file: string;
let clock: number;
const rollout = (id: string) => path.join(root, '2026', '12', '18', `rollout-2026-12-18T10-00-00-${id}.jsonl`);
const make = (mtimeOf: (f: string) => number | undefined = () => undefined) =>
  createCodexSessions({ file, sessionsRoot: root, now: () => clock, mtimeOf });
const hook = (id: string, event: string, extra: { cwd?: string; model?: string } = {}) => ({
  sessionId: id,
  transcriptPath: rollout(id),
  event,
  cwd: '/work/a',
  ...extra,
});

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-sessions-'));
  root = path.join(dir, 'codex', 'sessions');
  file = path.join(dir, 'claude', 'team8', 'codex-sessions.json');
  clock = 1_000_000;
});

describe('codexHome', () => {
  it('is CODEX_HOME when set, else ~/.codex', () => {
    expect(codexHome({ CODEX_HOME: '/x/codex' })).toBe('/x/codex');
    expect(codexHome({})).toBe(path.join(os.homedir(), '.codex'));
  });
});

describe('isCodexRollout', () => {
  it('is true only for a path under the sessions root', () => {
    expect(isCodexRollout(rollout('a'), root)).toBe(true);
    expect(isCodexRollout(path.join(dir, 'claude', 'projects', 'x', 'a.jsonl'), root)).toBe(false);
    expect(isCodexRollout(`${root}-other/a.jsonl`, root)).toBe(false);
    expect(isCodexRollout(undefined, root)).toBe(false);
    expect(isCodexRollout(path.join(root, '..x', 'a.jsonl'), root)).toBe(true);
  });
});

describe('createCodexSessions', () => {
  it('registers a session on its first hook and keeps what later hooks say', () => {
    const sessions = make();
    sessions.seen(hook('a', 'SessionStart', { model: 'gpt-6.1-terra' }));
    clock += 500;
    sessions.seen(hook('a', 'PreToolUse', { cwd: '/work/b' }));
    expect(sessions.live()).toEqual([
      { id: 'a', rollout: rollout('a'), cwd: '/work/b', model: 'gpt-6.1-terra', firstSeen: 1_000_000, lastEvent: 1_000_500, busy: false },
    ]);
    expect(sessions.get('a')?.cwd).toBe('/work/b');
  });

  it('ignores a hook whose transcript is not a Codex rollout', () => {
    const sessions = make();
    sessions.seen({ sessionId: 'c', transcriptPath: '/home/u/.claude/projects/x/c.jsonl', event: 'SessionStart' });
    expect(sessions.live()).toEqual([]);
  });

  it('is busy from a prompt until the turn stops', () => {
    const sessions = make();
    sessions.seen(hook('a', 'UserPromptSubmit'));
    expect(sessions.get('a')?.busy).toBe(true);
    sessions.seen(hook('a', 'PostToolUse'));
    expect(sessions.get('a')?.busy).toBe(true);
    sessions.seen(hook('a', 'Stop'));
    expect(sessions.get('a')?.busy).toBe(false);
  });

  it('retires a session on SessionEnd', () => {
    const sessions = make();
    sessions.seen(hook('a', 'SessionStart'));
    sessions.seen(hook('a', 'SessionEnd'));
    expect(sessions.live()).toEqual([]);
    expect(sessions.get('a')).toBeUndefined();
  });

  it('drops a session with no hook and no rollout write for an hour, and takes it back on its next hook', () => {
    const sessions = make();
    sessions.seen(hook('a', 'SessionStart'));
    clock += CODEX_QUIET_MS;
    expect(sessions.live()).toHaveLength(1);
    clock += 1;
    expect(sessions.live()).toEqual([]);
    sessions.seen(hook('a', 'PreToolUse'));
    expect(sessions.live()).toHaveLength(1);
  });

  it('keeps a quiet session whose rollout is still being written', () => {
    const sessions = make(() => clock - 1000);
    sessions.seen(hook('a', 'SessionStart'));
    clock += CODEX_QUIET_MS * 2;
    expect(sessions.live()).toHaveLength(1);
  });

  it('lists sessions oldest first', () => {
    const sessions = make();
    sessions.seen(hook('b', 'SessionStart'));
    clock += 10;
    sessions.seen(hook('a', 'SessionStart'));
    expect(sessions.live().map((s) => s.id)).toEqual(['b', 'a']);
  });

  it('survives a restart: a second registry on the same file sees the session', () => {
    make().seen(hook('a', 'SessionStart', { model: 'gpt-6.1-terra' }));
    expect(make().live().map((s) => s.id)).toEqual(['a']);
    make().seen(hook('a', 'SessionEnd'));
    expect(make().live()).toEqual([]);
  });

  it('does not load a saved row without its times', () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify([{ id: 'a', rollout: rollout('a'), cwd: '/x', firstSeen: 1, busy: false }]));
    expect(make().live()).toEqual([]);
  });

  it('does not rewrite the file for a repeat hook inside a minute, and refreshes it after', () => {
    const sessions = make();
    sessions.seen(hook('a', 'SessionStart'));
    const first = fs.readFileSync(file, 'utf8');
    clock += 59_000;
    sessions.seen(hook('a', 'PreToolUse'));
    expect(fs.readFileSync(file, 'utf8')).toBe(first);
    clock += 1_000;
    sessions.seen(hook('a', 'PreToolUse'));
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))[0].lastEvent).toBe(clock);
  });

  it('lets a subagent hook only refresh a registered session, never replace its rollout', () => {
    const sessions = make();
    sessions.seen(hook('a', 'SessionStart', { model: 'gpt-6.1-terra' }));
    sessions.seen(hook('a', 'UserPromptSubmit'));
    clock += 500;
    sessions.seen({ ...hook('a', 'SubagentStop', { cwd: '/elsewhere', model: 'other' }), transcriptPath: rollout('sub'), subagent: true });
    expect(sessions.get('a')).toEqual({
      id: 'a', rollout: rollout('a'), cwd: '/work/a', model: 'gpt-6.1-terra', firstSeen: 1_000_000, lastEvent: 1_000_500, busy: true,
    });
  });

  it('does not register a session from a subagent hook', () => {
    const sessions = make();
    sessions.seen({ ...hook('a', 'PreToolUse'), subagent: true });
    expect(sessions.live()).toEqual([]);
  });

  it('starts empty from a missing or broken file', () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{not json');
    expect(make().live()).toEqual([]);
  });
});

describe('threadNameOf', () => {
  it('reads the newest name Codex indexed for the session', async () => {
    const home = path.join(dir, 'codex');
    fs.mkdirSync(home, { recursive: true });
    fs.writeFileSync(
      path.join(home, 'session_index.jsonl'),
      [
        JSON.stringify({ id: 'a', thread_name: 'First name', updated_at: '2026-12-18T10:00:00Z' }),
        '{broken',
        JSON.stringify({ id: 'b', thread_name: 'Other', updated_at: '2026-12-18T10:01:00Z' }),
        JSON.stringify({ id: 'a', thread_name: 'Renamed', updated_at: '2026-12-18T10:02:00Z' }),
      ].join('\n'),
    );
    expect(await threadNameOf(home, 'a')).toBe('Renamed');
    expect(await threadNameOf(home, 'zzz')).toBeUndefined();
    expect(await threadNameOf(path.join(dir, 'nowhere'), 'a')).toBeUndefined();
  });
});
