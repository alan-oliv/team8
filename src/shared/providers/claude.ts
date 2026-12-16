import type { Dispatch, FileEdit, Part, SessionRecord, SpawnOutcome, SubagentNotice, Tokens } from '../record';
import { capText, tidy } from '../transcript';

/** The usage object Claude Code writes on an assistant message. */
export interface ClaudeUsage {
  input_tokens: number; output_tokens: number;
  cache_read_input_tokens?: number; cache_creation_input_tokens?: number;
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
  server_tool_use?: { web_search_requests?: number };
}

/** One parsed line of a Claude Code session file, loosely typed. */
export interface ClaudeLine {
  type?: string; uuid?: string; timestamp?: string; isSidechain?: boolean;
  isApiErrorMessage?: boolean; agentId?: string; subtype?: string;
  compactMetadata?: { postTokens?: number };
  message?: { id?: string; model?: string; role?: string; usage?: ClaudeUsage; content?: unknown };
  toolUseResult?: unknown;
  /**
   * A turn the harness queued rather than delivered — `type: 'attachment'`, no
   * `message` at all. A background subagent's completion arrives this way as
   * often as it arrives as an ordinary user turn, so both forms have to be read
   * to see one finish.
   */
  attachment?: { type?: string; prompt?: string };
}

export function parseLine(raw: string): ClaudeLine | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed as ClaudeLine;
}

export function tokensOfUsage(usage: ClaudeUsage): Tokens {
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const tokens: Tokens = {
    input: usage.input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    cacheWrite,
  };
  // ephemeral_5m is absent on lines that still report a cache_creation total, so
  // the long share is read from the 1h bucket and never from the remainder.
  const long = Math.min(usage.cache_creation?.ephemeral_1h_input_tokens ?? 0, cacheWrite);
  if (long > 0) tokens.cacheWriteLong = long;
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  if (searches > 0) tokens.webSearches = searches;
  return tokens;
}

const TOOL_INPUT_KEYS = [
  'command', 'file_path', 'path', 'pattern', 'query', 'url',
  'prompt', 'message', 'subject', 'description', 'taskId',
];

// `cd <somewhere> && ` / `cd <somewhere>; ` at the head of a command. Measured
// on a live console: 18 of 18 Bash lines opened with the same 43 characters, so
// three different commands rendered as the same 47-character row. The directory
// is constant context the header already carries; the command is the signal.
// A NEWLINE separates the two as often as `;` or `&&` does — measured on this
// machine's own transcripts, where every multi-line command opens that way.
// Anchored, and `cd` and its path must share a line and be ONE token, so `cd`
// alone, `cdk deploy`, `echo "cd /tmp"` and `git log | grep cd` all survive.
const LEADING_CD = /^cd[^\S\n]+("[^"]*"|'[^']*'|\S+)[^\S\n]*(?:&&|;|\n)\s*/;

function describeTool(name: string, input: unknown): string {
  if (!input || typeof input !== 'object') return name;
  const fields = input as Record<string, unknown>;
  for (const key of TOOL_INPUT_KEYS) {
    const value = fields[key];
    if (typeof value === 'string' && value.trim()) {
      const shown = name === 'Bash' ? value.replace(LEADING_CD, '') : value;
      return capText(`${name}(${tidy(shown)})`);
    }
  }
  return name;
}

function editsOf(name: string, input: unknown): FileEdit[] | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const fields = input as Record<string, unknown>;
  const path = fields.file_path;
  if (typeof path !== 'string' || !path) return undefined;
  if (name === 'Edit' && typeof fields.old_string === 'string' && typeof fields.new_string === 'string') {
    return [{ path, before: fields.old_string, after: fields.new_string }];
  }
  if (name === 'Write' && typeof fields.content === 'string') return [{ path, content: fields.content }];
  return undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/** The two names this runtime has given the subagent-dispatch tool. */
const SUBAGENT_TOOLS = new Set(['Task', 'Agent']);

function dispatchOf(name: string, input: unknown): Dispatch | undefined {
  if (!SUBAGENT_TOOLS.has(name)) return undefined;
  const fields = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const dispatch: Dispatch = {};
  const dispatchName = str(fields.name);
  const description = str(fields.description);
  const agentType = str(fields.subagent_type);
  const model = str(fields.model);
  if (dispatchName) dispatch.name = dispatchName;
  if (description) dispatch.description = description;
  if (agentType) dispatch.agentType = agentType;
  if (model) dispatch.model = model;
  return dispatch;
}

// `toolUseResult` hangs off the RECORD, not the block. A record carries one
// tool_result in every corpus seen, so reading it per block is safe.
function spawnOutcomeOf(result: unknown): SpawnOutcome | undefined {
  if (!result || typeof result !== 'object') return undefined;
  const r = result as Record<string, unknown>;
  const outcome: SpawnOutcome = {};
  const agentId = str(r.agentId);
  if (agentId) outcome.agentId = agentId;
  // A background launch answers the instant it is dispatched. Treating that
  // as a return would report every backgrounded agent as finished before it
  // had read its own prompt.
  if (r.status === 'async_launched' || r.isAsync === true) outcome.launched = true;
  // The same `Agent` tool spawns teammates and launches workflow runs, and
  // the call site looks identical — only the answer distinguishes them.
  if (r.status === 'teammate_spawned' || typeof r.teammate_id === 'string' || typeof r.runId === 'string') {
    outcome.notSubagent = true;
  }
  return Object.keys(outcome).length > 0 ? outcome : undefined;
}

// Claude Code records an answered AskUserQuestion as `toolUseResult: {
// questions, answers }`, answers keyed by question text — enough to draw it
// without the tool_use it answers.
function answeredQuestions(result: unknown): { header: string; answer: string }[] | undefined {
  if (!result || typeof result !== 'object') return undefined;
  const { questions, answers } = result as { questions?: unknown; answers?: unknown };
  if (!Array.isArray(questions) || !answers || typeof answers !== 'object') return undefined;
  return questions.map((q) => {
    const { question, header } = (q ?? {}) as { question?: unknown; header?: unknown };
    const answer = typeof question === 'string' ? (answers as Record<string, unknown>)[question] : undefined;
    return { header: typeof header === 'string' ? header : '', answer: typeof answer === 'string' ? answer : '' };
  });
}

function resultTextOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (block && typeof block === 'object') {
          const text = (block as { text?: unknown }).text;
          if (typeof text === 'string') return text;
        }
        return JSON.stringify(block);
      })
      .join(' ');
  }
  return JSON.stringify(content ?? '');
}

const NOTIFICATION = /<task-notification>([\s\S]*?)<\/task-notification>/;
const NOTIFIED_TOOL_USE = /<tool-use-id>([\s\S]*?)<\/tool-use-id>/g;
/**
 * The other id a notification may name its subject by. Almost every
 * notification carries both, but the sweep a RESUMED session emits for agents
 * it inherited — `status: stopped`, no completion record on disk — carries only
 * these, and several at once. Measured on this machine: 166 of 170
 * notifications carry `<tool-use-id>`, and the 4 that do not are that sweep.
 */
const NOTIFIED_TASK_ID = /<task-id>([\s\S]*?)<\/task-id>/g;
const NOTIFIED_STATUS = /<status>([\s\S]*?)<\/status>/;
const NOTIFIED_SUMMARY = /<summary>([\s\S]*?)<\/summary>/;

/**
 * The completion of a BACKGROUND launch. Its tool_result answered at dispatch
 * time and said nothing about the outcome, so this frame is the only record on
 * either side that says a background subagent came back.
 *
 * It arrives in two forms — as an ordinary user turn once delivered, and as a
 * `type: 'attachment'` record with no `message` at all while it is still queued
 * — and both are ordinary on a real machine, so both are read.
 */
function noticesOf(line: ClaudeLine): SubagentNotice[] {
  const content = line.message?.content;
  const text = typeof content === 'string' ? content : line.attachment?.prompt;
  if (typeof text !== 'string' || !text.includes('<task-notification>')) return [];
  const body = NOTIFICATION.exec(text)?.[1];
  if (!body) return [];
  const status = NOTIFIED_STATUS.exec(body)?.[1]?.trim();
  const summary = str(NOTIFIED_SUMMARY.exec(body)?.[1]?.trim());
  // `completed` is the ordinary outcome; `stopped`, `killed` and `failed` are
  // the runtime saying it did not, so they are reported rather than smoothed.
  const failed = status !== undefined && status !== 'completed';

  // ONE notice per id, not just the first: the resumed-session sweep names four
  // agents in a single notification, and reading only the head left the other
  // three `running` — with lifelines that ran to `now` for as long as the
  // console stayed open, which on a week-old session is a week-long bar.
  const callIds = [...body.matchAll(NOTIFIED_TOOL_USE)].map((m) => str(m[1]?.trim())).filter(Boolean) as string[];
  const agentIds = [...body.matchAll(NOTIFIED_TASK_ID)].map((m) => str(m[1]?.trim())).filter(Boolean) as string[];
  // The call id is the primary key, so it wins when both are present.
  const named: SubagentNotice[] = callIds.length
    ? callIds.map((callId) => ({ callId }))
    : agentIds.map((agentId) => ({ agentId }));
  return named.map((n) => ({ ...n, ...(summary ? { summary } : {}), ...(failed ? { failed: true as const } : {}) }));
}

type Block = {
  type?: string; text?: unknown; id?: unknown; name?: unknown; input?: unknown;
  tool_use_id?: unknown; content?: unknown; is_error?: unknown;
};

function partsOf(line: ClaudeLine): Part[] {
  const content = line.message?.content;
  if (line.type === 'user' && typeof content === 'string') return [{ kind: 'text', text: content, delivered: true }];
  if ((line.type !== 'user' && line.type !== 'assistant') || !Array.isArray(content)) return [];

  const parts: Part[] = [];
  for (const block of content as Block[]) {
    if (!block || typeof block !== 'object') continue;
    if (block.type === 'text' && typeof block.text === 'string') {
      parts.push({ kind: 'text', text: block.text });
    } else if (line.type === 'assistant' && block.type === 'tool_use' && typeof block.name === 'string') {
      const edits = editsOf(block.name, block.input);
      const dispatch = dispatchOf(block.name, block.input);
      parts.push({
        kind: 'toolCall',
        callId: typeof block.id === 'string' ? block.id : '',
        tool: block.name,
        label: describeTool(block.name, block.input),
        ...(edits ? { edits } : {}),
        ...(dispatch ? { dispatch } : {}),
      });
    } else if (line.type === 'user' && block.type === 'tool_result') {
      const answers = answeredQuestions(line.toolUseResult);
      const spawn = spawnOutcomeOf(line.toolUseResult);
      parts.push({
        kind: 'toolResult',
        callId: typeof block.tool_use_id === 'string' ? block.tool_use_id : '',
        text: resultTextOf(block.content),
        ...(block.is_error === true ? { error: true as const } : {}),
        ...(answers ? { answers } : {}),
        ...(spawn ? { spawn } : {}),
      });
    }
  }
  return parts;
}

// Claude Code writes these once a turn is over, stamped after its Stop hook
// (and away_summary minutes later), so as activity they flip an idle lead back.
const AFTER_STOP = new Set(['stop_hook_summary', 'turn_duration', 'away_summary']);

function convert(line: ClaudeLine): SessionRecord {
  const ts = line.timestamp ? Date.parse(line.timestamp) : NaN;
  const role = line.type === 'user' || line.type === 'assistant' || line.type === 'system' ? line.type : 'other';
  const rec: SessionRecord = { id: typeof line.uuid === 'string' ? line.uuid : '', role, parts: partsOf(line) };
  if (!Number.isNaN(ts)) rec.ts = ts;

  if (line.type === 'assistant') {
    if (line.message?.model) rec.model = line.message.model;
    const usage = line.message?.usage;
    if (usage) rec.call = { id: line.message?.id ?? line.uuid ?? '', tokens: tokensOfUsage(usage) };
  }

  const flags: NonNullable<SessionRecord['flags']> = {};
  if (line.isApiErrorMessage) flags.apiError = true;
  if (line.isSidechain === true) flags.sidechain = true;
  if ((line.type === 'system' && AFTER_STOP.has(line.subtype ?? '')) || line.attachment?.type === 'hook_success') {
    flags.afterStop = true;
  }
  if (line.type === 'user' && line.toolUseResult !== undefined) flags.toolDone = true;
  if (Object.keys(flags).length > 0) rec.flags = flags;

  if (line.type === 'system' && line.subtype === 'compact_boundary') {
    const postTokens = line.compactMetadata?.postTokens;
    rec.compaction = postTokens === undefined ? {} : { postTokens };
  }

  if (rec.ts !== undefined) {
    const notices = noticesOf(line);
    if (notices.length > 0) rec.notices = notices;
  }
  return rec;
}

// project() memoises what it derives from a record on the record object, so one
// line must always give back the same record.
const converted = new WeakMap<ClaudeLine, SessionRecord>();

export function recordOf(line: ClaudeLine): SessionRecord {
  // `WeakMap.set` throws on a primitive key; a hand-edited log can hold one.
  if (line === null || typeof line !== 'object') return { id: '', role: 'other', parts: [] };
  let rec = converted.get(line);
  if (!rec) {
    rec = convert(line);
    converted.set(line, rec);
  }
  return rec;
}

export interface RecordReader {
  /** The records of one batch of lines from one file, in order. */
  read(lines: readonly string[]): SessionRecord[];
}

/** One per session file. Claude's lines stand alone, so this one holds no state. */
export function createReader(): RecordReader {
  return {
    read(lines) {
      const records: SessionRecord[] = [];
      for (const raw of lines) {
        const line = parseLine(raw);
        if (line) records.push(recordOf(line));
      }
      return records;
    },
  };
}
