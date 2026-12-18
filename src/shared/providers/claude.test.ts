import { describe, it, expect } from 'vitest';
import { createReader, parseLine, recordOf, tokensOfUsage, type ClaudeLine } from './claude';

const TS = '2026-12-16T10:00:00.000Z';
const AT = Date.parse(TS);
const line = (over: Record<string, unknown>): ClaudeLine => ({ uuid: 'u1', timestamp: TS, ...over }) as ClaudeLine;
const assistant = (content: unknown, message: Record<string, unknown> = {}) =>
  line({ type: 'assistant', message: { role: 'assistant', content, ...message } });
const user = (content: unknown, over: Record<string, unknown> = {}) =>
  line({ type: 'user', message: { role: 'user', content }, ...over });

describe('recordOf: identity', () => {
  it('carries the uuid, the timestamp in ms and the role', () => {
    expect(recordOf(assistant([]))).toEqual({ id: 'u1', ts: AT, role: 'assistant', parts: [] });
  });

  it('keeps a line with no uuid or timestamp as a record with an empty id and no ts', () => {
    expect(recordOf({ type: 'user' } as ClaudeLine)).toEqual({ id: '', role: 'user', parts: [] });
  });

  it('files any other line type under "other"', () => {
    expect(recordOf(line({ type: 'file-history-snapshot' })).role).toBe('other');
  });

  it('reads a null line as an empty other record', () => {
    expect(recordOf(null as unknown as ClaudeLine)).toEqual({ id: '', role: 'other', parts: [] });
  });

  it('returns the same record object for the same line object', () => {
    const l = assistant([{ type: 'text', text: 'hi' }]);
    expect(recordOf(l)).toBe(recordOf(l));
  });
});

describe('recordOf: text', () => {
  it('reads an assistant text block as written, untidied', () => {
    expect(recordOf(assistant([{ type: 'text', text: '  two  spaces ' }])).parts).toEqual([
      { kind: 'text', text: '  two  spaces ' },
    ]);
  });

  it('marks a user turn that arrived as one string as delivered', () => {
    expect(recordOf(user('hello')).parts).toEqual([{ kind: 'text', text: 'hello', delivered: true }]);
  });

  it('keeps a tool result and a text block of one user turn in order', () => {
    const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1', content: 'r' }, { type: 'text', text: 't' }]));
    expect(rec.parts).toEqual([
      { kind: 'toolResult', callId: 't1', text: 'r' },
      { kind: 'text', text: 't' },
    ]);
  });

  it('does not mark a user text block as delivered', () => {
    expect(recordOf(user([{ type: 'text', text: 'hello' }])).parts).toEqual([{ kind: 'text', text: 'hello' }]);
  });
});

describe('recordOf: tool calls', () => {
  it('labels a call by its first describing argument', () => {
    const rec = recordOf(assistant([{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: '/a/b.ts' } }]));
    expect(rec.parts).toEqual([{ kind: 'toolCall', callId: 't1', tool: 'Read', label: 'Read(/a/b.ts)' }]);
  });

  it('strips a leading cd from a Bash label', () => {
    const rec = recordOf(assistant([{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'cd /repo && npm test' } }]));
    expect(rec.parts[0]).toMatchObject({ label: 'Bash(npm test)' });
  });

  it('labels a call with no describing argument by its name alone', () => {
    const rec = recordOf(assistant([{ type: 'tool_use', id: 't1', name: 'TaskList', input: {} }]));
    expect(rec.parts[0]).toMatchObject({ label: 'TaskList' });
  });

  it('reads an Edit as a before and after edit', () => {
    const rec = recordOf(
      assistant([{ type: 'tool_use', id: 't1', name: 'Edit', input: { file_path: '/a.ts', old_string: 'x', new_string: 'y' } }]),
    );
    expect(rec.parts[0]).toMatchObject({ edits: [{ path: '/a.ts', before: 'x', after: 'y' }] });
  });

  it('reads a Write as a content edit', () => {
    const rec = recordOf(assistant([{ type: 'tool_use', id: 't1', name: 'Write', input: { file_path: '/a.ts', content: 'z' } }]));
    expect(rec.parts[0]).toMatchObject({ edits: [{ path: '/a.ts', content: 'z' }] });
  });

  it('gives an Edit missing a string no edits', () => {
    const rec = recordOf(assistant([{ type: 'tool_use', id: 't1', name: 'Edit', input: { file_path: '/a.ts', old_string: 'x' } }]));
    expect(rec.parts[0]).not.toHaveProperty('edits');
  });

  it('reads a Task or Agent call as a dispatch', () => {
    const input = { name: 'scout', description: 'Look around', subagent_type: 'Explore', model: 'haiku', prompt: 'go' };
    for (const name of ['Task', 'Agent']) {
      const rec = recordOf(assistant([{ type: 'tool_use', id: 't1', name, input }]));
      expect((rec.parts[0] as { dispatch?: unknown }).dispatch).toEqual({
        name: 'scout',
        description: 'Look around',
        agentType: 'Explore',
        model: 'haiku',
      });
    }
  });

  it('marks a dispatch with no usable input as an empty dispatch', () => {
    const rec = recordOf(assistant([{ type: 'tool_use', id: 't1', name: 'Agent' }]));
    expect((rec.parts[0] as { dispatch?: unknown }).dispatch).toEqual({});
  });

  it('gives a call with no id an empty callId', () => {
    const rec = recordOf(assistant([{ type: 'tool_use', name: 'Bash', input: { command: 'ls' } }]));
    expect(rec.parts[0]).toMatchObject({ callId: '' });
  });
});

describe('recordOf: tool results', () => {
  it('reads a string result as written and marks the tool done', () => {
    const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1', content: 'ok  done' }], { toolUseResult: {} }));
    expect(rec.parts).toEqual([{ kind: 'toolResult', callId: 't1', text: 'ok  done' }]);
    expect(rec.flags).toEqual({ toolDone: true });
  });

  it('joins text blocks with a space and keeps a non-text block as JSON', () => {
    const content = [{ type: 'text', text: 'a' }, { type: 'image', source: 1 }];
    const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1', content }]));
    expect(rec.parts[0]).toMatchObject({ text: 'a {"type":"image","source":1}' });
  });

  it('reads a result with no content as two quote characters, as the renderer shows it today', () => {
    const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1' }]));
    expect(rec.parts[0]).toMatchObject({ text: '""' });
  });

  it('marks a failed result', () => {
    const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1', content: 'boom', is_error: true }]));
    expect(rec.parts[0]).toMatchObject({ error: true });
  });

  it('reads the answers to a question prompt, keyed by question text', () => {
    const toolUseResult = { questions: [{ question: 'Which?', header: 'Pick' }], answers: { 'Which?': 'A' } };
    const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1', content: 'x' }], { toolUseResult }));
    expect(rec.parts[0]).toMatchObject({ answers: [{ header: 'Pick', answer: 'A' }] });
  });

  it('reads a background launch as launched, with its agent id', () => {
    const toolUseResult = { status: 'async_launched', agentId: 'a1' };
    const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1', content: 'x' }], { toolUseResult }));
    expect(rec.parts[0]).toMatchObject({ spawn: { agentId: 'a1', launched: true } });
  });

  it.each([{ status: 'teammate_spawned' }, { teammate_id: 'x@team' }, { runId: 'wf_1' }])(
    'reads %o as not a subagent',
    (toolUseResult) => {
      const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1', content: 'x' }], { toolUseResult }));
      expect(rec.parts[0]).toMatchObject({ spawn: { notSubagent: true } });
    },
  );

  it('leaves spawn off an ordinary result', () => {
    const rec = recordOf(user([{ type: 'tool_result', tool_use_id: 't1', content: 'x' }], { toolUseResult: { stdout: 'x' } }));
    expect(rec.parts[0]).not.toHaveProperty('spawn');
  });
});

describe('recordOf: model and usage', () => {
  it('carries the model of an assistant line that has no usage', () => {
    const rec = recordOf(assistant([], { model: 'claude-opus-5-5' }));
    expect(rec.model).toBe('claude-opus-5-5');
    expect(rec).not.toHaveProperty('call');
  });

  it('reads usage as one model call keyed by the message id', () => {
    const usage = {
      input_tokens: 2,
      output_tokens: 7,
      cache_read_input_tokens: 100,
      cache_creation_input_tokens: 50,
      cache_creation: { ephemeral_1h_input_tokens: 20 },
      server_tool_use: { web_search_requests: 3 },
    };
    const rec = recordOf(assistant([], { id: 'msg_1', model: 'claude-opus-5-5', usage }));
    expect(rec.call).toEqual({
      id: 'msg_1',
      tokens: { input: 2, output: 7, cacheRead: 100, cacheWrite: 50, cacheWriteLong: 20, webSearches: 3 },
    });
  });

  it('keeps the call of an API error line that has usage', () => {
    const rec = recordOf(
      line({ type: 'assistant', isApiErrorMessage: true, message: { id: 'msg_1', content: [], usage: { input_tokens: 1, output_tokens: 1 } } }),
    );
    expect(rec.call).toEqual({ id: 'msg_1', tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } });
    expect(rec.flags).toEqual({ apiError: true });
  });

  it('falls back to the uuid when the message has no id', () => {
    expect(recordOf(assistant([], { usage: { input_tokens: 1, output_tokens: 1 } })).call?.id).toBe('u1');
  });
});

describe('tokensOfUsage', () => {
  it('reads missing counts as 0 and leaves the optional classes off', () => {
    expect(tokensOfUsage({ input_tokens: 1, output_tokens: 2 })).toEqual({ input: 1, output: 2, cacheRead: 0, cacheWrite: 0 });
  });

  it('never lets the long-retention share exceed the cache write total', () => {
    const t = tokensOfUsage({
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 10,
      cache_creation: { ephemeral_1h_input_tokens: 99 },
    });
    expect(t.cacheWriteLong).toBe(10);
  });
});

describe('recordOf: flags, compaction, notices', () => {
  it('flags an API error and a sidechain line', () => {
    const rec = recordOf(line({ type: 'assistant', isApiErrorMessage: true, isSidechain: true, message: { content: [] } }));
    expect(rec.flags).toEqual({ apiError: true, sidechain: true });
  });

  it.each(['stop_hook_summary', 'turn_duration', 'away_summary'])('flags a system %s line as after the stop', (subtype) => {
    expect(recordOf(line({ type: 'system', subtype })).flags).toEqual({ afterStop: true });
  });

  it('flags a hook_success attachment as after the stop', () => {
    expect(recordOf(line({ type: 'attachment', attachment: { type: 'hook_success' } })).flags).toEqual({ afterStop: true });
  });

  it('reads a compact boundary with its post-compaction size', () => {
    const rec = recordOf(line({ type: 'system', subtype: 'compact_boundary', compactMetadata: { postTokens: 1234 } }));
    expect(rec.compaction).toEqual({ postTokens: 1234 });
  });

  it('reads a compact boundary with no metadata as an empty compaction', () => {
    expect(recordOf(line({ type: 'system', subtype: 'compact_boundary' })).compaction).toEqual({});
  });

  const notice = (body: string) => `<task-notification>${body}</task-notification>`;

  it('reads a delivered background completion as a notice by call id', () => {
    const text = notice('<tool-use-id>t1</tool-use-id><task-id>a1</task-id><status>completed</status><summary>All good</summary>');
    expect(recordOf(user(text)).notices).toEqual([{ callId: 't1', summary: 'All good' }]);
  });

  it('reads a queued completion from an attachment, and a non-completed status as failed', () => {
    const prompt = notice('<tool-use-id>t1</tool-use-id><status>killed</status>');
    const rec = recordOf(line({ type: 'attachment', attachment: { type: 'queued_command', prompt } }));
    expect(rec.notices).toEqual([{ callId: 't1', failed: true }]);
  });

  it('reads one notice per agent when a resumed session names several by task id only', () => {
    const text = notice('<task-id>a1</task-id><task-id>a2</task-id><status>stopped</status>');
    expect(recordOf(user(text)).notices).toEqual([
      { agentId: 'a1', failed: true },
      { agentId: 'a2', failed: true },
    ]);
  });

  it('reads no notice off a line with no timestamp', () => {
    const text = notice('<tool-use-id>t1</tool-use-id><status>completed</status>');
    expect(recordOf({ type: 'user', uuid: 'u1', message: { content: text } } as ClaudeLine)).not.toHaveProperty('notices');
  });
});

describe('parseLine and createReader', () => {
  it('parses an object line and rejects blank, malformed and non-object lines', () => {
    expect(parseLine('{"type":"user"}')).toEqual({ type: 'user' });
    for (const bad of ['', '   ', '{nope', '[]', 'null', '3']) expect(parseLine(bad)).toBeNull();
  });

  it('turns every parseable line into exactly one record, in order', () => {
    const lines = [
      JSON.stringify({ type: 'user', uuid: 'a', timestamp: TS, message: { content: 'hi' } }),
      '{broken',
      JSON.stringify({ type: 'summary' }),
      JSON.stringify({ type: 'assistant', uuid: 'b', timestamp: TS, message: { content: [] } }),
    ];
    expect(createReader().read(lines).map((r) => [r.id, r.role])).toEqual([
      ['a', 'user'],
      ['', 'other'],
      ['b', 'assistant'],
    ]);
  });
});
