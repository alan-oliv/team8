import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Part, SessionRecord } from '../record';
import { agentNameOf, createReader, metaOf } from './codex';

const linesOf = (name: string): string[] =>
  readFileSync(new URL(`../../../fixtures/codex/${name}.jsonl`, import.meta.url), 'utf8').trim().split('\n');
const line = (ordinal: number, type: string, payload: unknown): string =>
  JSON.stringify({ timestamp: '2026-12-16T15:27:27.000Z', ordinal, type, payload });
const read = (name: string): SessionRecord[] => createReader().read(linesOf(name));
const parts = <K extends Part['kind']>(records: SessionRecord[], kind: K) =>
  records.flatMap((r) => r.parts).filter((p): p is Extract<Part, { kind: K }> => p.kind === kind);
const SUB = '01a27f4e-4c08-7d51-be2d-d1531d5ed4b7';

describe('metaOf', () => {
  it('reads a subagent rollout: its parent, its path and where its own history starts', () => {
    const meta = metaOf(linesOf('subagent')[0]);
    expect(meta).toMatchObject({
      id: SUB,
      parent: '01a27f4e-394b-7e22-9f96-c40f9dc7dbcb',
      agentPath: '/root/list_files',
      historyStart: 16,
    });
    expect(agentNameOf(meta!)).toBe('list_files');
  });
  it('reads a lead rollout as having no parent', () => {
    const meta = metaOf(linesOf('lead-patch')[0]);
    expect(meta?.id).toBe('01a27f77-2a1f-73a2-880c-36fae453e4fb');
    expect(meta?.parent).toBeUndefined();
    expect(agentNameOf(meta!)).toBeUndefined();
  });
  it('answers null for a line that is not a session_meta', () => {
    expect(metaOf('not json')).toBeNull();
    expect(metaOf(line(3, 'turn_context', { model: 'x' }))).toBeNull();
  });
});

describe('createReader', () => {
  it.each(['lead-patch', 'lead-spawn', 'subagent'])('gives one record per line of %s', (name) => {
    expect(read(name)).toHaveLength(linesOf(name).length);
  });

  it('shows each typed message once, though Codex writes it twice', () => {
    const records = read('lead-patch');
    const typed = records.filter((r) => r.role === 'user' && parts([r], 'text').some((p) => p.text.includes('change the word probe')));
    expect(typed).toHaveLength(1);
    const said = records.filter((r) => r.role === 'assistant' && parts([r], 'text').length > 0);
    expect(said).toHaveLength(2);
    expect(said[0].model).toBe('gpt-6.1-terra');
  });

  it('keeps the system prompt and the environment block out of the stream', () => {
    for (const p of parts(read('lead-patch'), 'text')) {
      expect(p.text).not.toContain('scrubbed');
      expect(p.text).not.toContain('<environment_context>');
    }
  });

  it('labels an exec call by the command it runs and joins its output by call id', () => {
    const records = read('lead-patch');
    const call = parts(records, 'toolCall')[0];
    expect(call).toMatchObject({ tool: 'exec', label: 'exec(cat README.md)', callId: 'call_f49c105ecbf54257a2d162965a38c90b' });
    const done = records.find((r) => parts([r], 'toolResult').some((p) => p.callId === call.callId))!;
    expect(done.role).toBe('user');
    expect(done.flags?.toolDone).toBe(true);
    expect(parts([done], 'toolResult')[0].text).toContain('probe');
  });

  it('turns a file change into an apply_patch call carrying the edits', () => {
    const patch = parts(read('lead-patch'), 'toolCall').find((p) => p.tool === 'apply_patch')!;
    expect(patch.label).toBe('apply_patch(README.md +1)');
    expect(patch.edits).toEqual([
      { path: '/work/probe/README.md', unifiedDiff: '@@ -1 +1 @@\n-probe\n+probed\n' },
      { path: '/work/probe/notes.txt', content: 'alpha\nbeta\n' },
    ]);
  });

  it('reads one model call per usage line, with cached tokens taken out of input', () => {
    const calls = read('lead-patch').filter((r) => r.call);
    expect(calls).toHaveLength(3);
    expect(calls[0]).toMatchObject({
      role: 'assistant',
      model: 'gpt-6.1-terra',
      call: {
        id: 'resp_0d488951a3433579016b22ade1dec487d28d4938d8f74d4252',
        tokens: { input: 8634, cacheRead: 13440, cacheWrite: 0, output: 107, reasoning: 0 },
      },
    });
  });

  it('reads a spawn: the dispatch, the agent it started and its finish', () => {
    const records = read('lead-spawn');
    const spawn = parts(records, 'toolCall').find((p) => p.tool === 'spawn_agent')!;
    expect(spawn.dispatch).toEqual({ name: 'list_files' });
    const started = parts(records, 'toolResult').find((p) => p.spawn)!;
    expect(started).toMatchObject({ callId: spawn.callId, spawn: { agentId: SUB, launched: true } });
    // The call's own output only says the task name. Read as a result it would look like the subagent's return.
    expect(parts(records, 'toolResult').filter((p) => p.callId === spawn.callId)).toHaveLength(1);
    const output = records.find((r) => r.id === 'cx16')!;
    expect(output).toMatchObject({ role: 'user', parts: [], flags: { toolDone: true } });
    expect(records.flatMap((r) => r.notices ?? [])).toEqual([{ agentId: SUB }]);
  });

  it('counts nothing from the parent history a subagent rollout opens with', () => {
    const records = read('subagent');
    for (const r of records.slice(0, 16)) expect(r).toMatchObject({ role: 'other', parts: [] });
    expect(records.slice(0, 16).some((r) => r.call)).toBe(false);
    expect(records.filter((r) => r.call)).toHaveLength(2);
  });

  it('gives the same records whether the lines arrive at once or one at a time', () => {
    const lines = linesOf('lead-spawn');
    const reader = createReader();
    expect(lines.flatMap((l) => reader.read([l]))).toEqual(read('lead-spawn'));
  });

  it('picks up mid-file from the head it is primed with', () => {
    const lines = linesOf('subagent');
    expect(createReader(lines.slice(0, 22)).read(lines.slice(22))).toEqual(read('subagent').slice(22));
  });

  it('knows a spawn call from the head it is primed with, so its output is still not a result', () => {
    const lines = linesOf('lead-spawn');
    const at = lines.findIndex((l) => l.includes('"name":"spawn_agent"')) + 1;
    const rest = createReader(lines.slice(0, at)).read(lines.slice(at));
    expect(rest).toEqual(read('lead-spawn').slice(at));
    expect(rest.find((r) => r.id === 'cx16')).toMatchObject({ role: 'user', parts: [] });
  });

  it('gives ids that are stable across reads and unique in a file', () => {
    const ids = read('lead-patch').map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(read('lead-patch').map((r) => r.id)).toEqual(ids);
  });

  it('keeps a line it does not know as a record with nothing in it, and skips a broken one', () => {
    const records = createReader().read([line(0, 'brand_new_thing', { a: 1 }), '{broken', line(1, 'compacted', {})]);
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({ role: 'other', parts: [] });
    expect(records[1]).toMatchObject({ role: 'system', compaction: {} });
  });
});
