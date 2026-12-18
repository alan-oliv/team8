import type { FileEdit, Part, SessionRecord, Tokens } from '../record';
import type { RecordReader } from './claude';

type Bag = Record<string, unknown>;
const bag = (v: unknown): Bag => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : {});
const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

function parse(raw: string): Bag | null {
  try {
    const v: unknown = JSON.parse(raw.trim());
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Bag) : null;
  } catch {
    return null;
  }
}

export interface CodexMeta {
  id: string;
  parent?: string;
  agentPath?: string;
  cwd?: string;
  cliVersion?: string;
  /** The first ordinal that is the subagent's own; lines below it copy the parent. */
  historyStart?: number;
}

export function metaOf(firstLine: string): CodexMeta | null {
  const line = parse(firstLine);
  if (!line || line.type !== 'session_meta') return null;
  const p = bag(line.payload);
  const id = str(p.id);
  if (!id) return null;
  const start = p.subagent_history_start_ordinal;
  return {
    id,
    parent: str(p.parent_thread_id),
    agentPath: str(p.agent_path),
    cwd: str(p.cwd),
    cliVersion: str(p.cli_version),
    historyStart: typeof start === 'number' ? start : undefined,
  };
}

export function agentNameOf(meta: CodexMeta): string | undefined {
  return meta.parent ? meta.agentPath?.split('/').filter(Boolean).pop() : undefined;
}

const textOf = (content: unknown): string =>
  typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map((c) => str(bag(c).text) ?? '').filter(Boolean).join('\n')
      : '';

const LABEL_CUT = 80;
const cut = (s: string): string => {
  const one = s.split('\n')[0].trim();
  return one.length > LABEL_CUT ? `${one.slice(0, LABEL_CUT)}…` : one;
};
// `exec` runs a script; the command inside it is what a reader wants to see.
const EXEC_CMD = /exec_command\(\{\s*"?cmd"?\s*:\s*"((?:[^"\\]|\\.)*)"/;

function labelOf(tool: string, input: unknown): string {
  if (typeof input === 'string') {
    const cmd = EXEC_CMD.exec(input);
    if (cmd) {
      try {
        return `${tool}(${cut(JSON.parse(`"${cmd[1]}"`) as string)})`;
      } catch {
        // an escape JSON does not know: fall through to the script's first line
      }
    }
    return `${tool}(${cut(input)})`;
  }
  const first = Object.values(bag(input)).find((v): v is string => typeof v === 'string');
  return first ? `${tool}(${cut(first)})` : tool;
}

function editsOf(changes: unknown): FileEdit[] {
  const edits: FileEdit[] = [];
  for (const [path, raw] of Object.entries(bag(changes))) {
    const c = bag(raw);
    if (typeof c.unified_diff === 'string') edits.push({ path, unifiedDiff: c.unified_diff });
    else if (typeof c.content === 'string') edits.push({ path, content: c.content });
  }
  return edits;
}

function tokensOf(usage: unknown): Tokens {
  const u = bag(usage);
  const cached = count(u.cached_input_tokens);
  return {
    // OpenAI counts cached tokens inside input; the record never does.
    input: Math.max(0, count(u.input_tokens) - cached),
    output: count(u.output_tokens),
    reasoning: count(u.reasoning_output_tokens),
    cacheRead: cached,
    cacheWrite: count(u.cache_write_input_tokens),
  };
}

/** One per rollout file. `head` is the file's first lines when reading starts past them. */
export function createReader(head: readonly string[] = []): RecordReader {
  let model: string | undefined;
  let historyStart: number | undefined;
  // Call ids of spawn_agent calls, whose output is not the subagent's return.
  const spawnCalls = new Set<string>();

  const remember = (line: Bag): void => {
    const p = bag(line.payload);
    if (line.type === 'session_meta' && historyStart === undefined) {
      const start = p.subagent_history_start_ordinal;
      historyStart = typeof start === 'number' ? start : 0;
    }
    if (line.type === 'response_item' && (p.type === 'function_call' || p.type === 'custom_tool_call')) {
      const callId = str(p.call_id);
      if (p.name === 'spawn_agent' && callId) spawnCalls.add(callId);
    }
    if (line.type === 'turn_context') model = str(p.model) ?? model;
    if (line.type === 'event_msg' && p.type === 'thread_settings_applied') {
      model = str(bag(p.thread_settings).model) ?? model;
    }
  };

  const convert = (line: Bag): SessionRecord => {
    const ordinal = typeof line.ordinal === 'number' ? line.ordinal : -1;
    const ts = Date.parse(str(line.timestamp) ?? '');
    const base = { id: ordinal >= 0 ? `cx${ordinal}` : '', ...(Number.isFinite(ts) ? { ts } : {}) };
    const other: SessionRecord = { ...base, role: 'other', parts: [] };
    if (ordinal < (historyStart ?? 0)) return other;
    const p = bag(line.payload);
    const said = (role: 'user' | 'assistant', part: Part): SessionRecord => ({
      ...base,
      role,
      parts: [part],
      ...(role === 'assistant' && model ? { model } : {}),
    });

    if (line.type === 'token_usage_record') {
      return {
        ...base,
        role: 'assistant',
        parts: [],
        ...(model ? { model } : {}),
        call: { id: str(p.response_id) ?? base.id, tokens: tokensOf(p.usage ?? p.turn_token_usage) },
      };
    }
    if (line.type === 'compacted') return { ...base, role: 'system', parts: [], compaction: {} };

    if (line.type === 'response_item') {
      if (p.type === 'message') {
        const text = textOf(p.content);
        if (p.role === 'assistant' && text) return said('assistant', { kind: 'text', text });
        // Codex writes the environment block as a user turn; nobody typed it.
        if (p.role === 'user' && text && !text.startsWith('<environment_context>')) {
          return said('user', { kind: 'text', text });
        }
        return other;
      }
      if (p.type === 'function_call' || p.type === 'custom_tool_call') {
        const tool = str(p.name) ?? 'tool';
        const input = p.type === 'function_call' ? (parse(str(p.arguments) ?? '') ?? {}) : p.input;
        const taskName = tool === 'spawn_agent' ? str(bag(input).task_name) : undefined;
        return said('assistant', {
          kind: 'toolCall',
          callId: str(p.call_id) ?? '',
          tool,
          label: taskName ? `${tool}(${taskName})` : labelOf(tool, input),
          ...(tool === 'spawn_agent' ? { dispatch: taskName ? { name: taskName } : {} } : {}),
        });
      }
      if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
        if (spawnCalls.has(str(p.call_id) ?? '')) return { ...base, role: 'user', parts: [], flags: { toolDone: true } };
        return {
          ...said('user', { kind: 'toolResult', callId: str(p.call_id) ?? '', text: textOf(p.output) }),
          flags: { toolDone: true },
        };
      }
      return other;
    }

    if (line.type === 'event_msg' && p.type === 'item_completed') {
      const item = bag(p.item);
      if (item.type === 'FileChange') {
        const edits = editsOf(item.changes);
        if (edits.length === 0) return other;
        const first = edits[0].path.split('/').pop() ?? edits[0].path;
        return said('assistant', {
          kind: 'toolCall',
          callId: str(item.id) ?? base.id,
          tool: 'apply_patch',
          label: `apply_patch(${first}${edits.length > 1 ? ` +${edits.length - 1}` : ''})`,
          edits,
        });
      }
      if (item.type === 'SubAgentActivity') {
        const agentId = str(item.agent_thread_id);
        if (!agentId) return other;
        if (item.kind === 'started') {
          return said('user', {
            kind: 'toolResult',
            callId: str(item.id) ?? '',
            text: '',
            spawn: { agentId, launched: true },
          });
        }
        if (item.kind === 'completed') return { ...base, role: 'user', parts: [], notices: [{ agentId }] };
      }
    }
    return other;
  };

  for (const raw of head) {
    const line = parse(raw);
    if (line) remember(line);
  }
  return {
    read(lines) {
      const records: SessionRecord[] = [];
      for (const raw of lines) {
        const line = parse(raw);
        if (!line) continue;
        remember(line);
        records.push(convert(line));
      }
      return records;
    },
  };
}
