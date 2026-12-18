/**
 * One record of a session, in the console's own shape. A provider adapter
 * (src/shared/providers/) is the only code that knows how a CLI writes its
 * session file; everything from the store onwards reads this.
 */
export interface SessionRecord {
  /** Stable across re-reads of the same file; the projection's dedupe key. '' when the source line has none. */
  id: string;
  /** Epoch ms. Absent when the source line has no usable timestamp. */
  ts?: number;
  /** 'other' is any line that is none of the three: it still counts as a record and as activity. */
  role: 'user' | 'assistant' | 'system' | 'other';
  parts: Part[];
  /** The model an assistant record names, with or without a call. */
  model?: string;
  /** Present when this record closes one model call. */
  call?: ModelCall;
  flags?: {
    apiError?: true;
    sidechain?: true;
    /** Written after the turn ended, so it is not activity. */
    afterStop?: true;
    /** This record reports a tool as finished. */
    toolDone?: true;
  };
  /** A compaction boundary. */
  compaction?: { postTokens?: number };
  /** Background subagents this record reports as finished. */
  notices?: SubagentNotice[];
}

export interface TextPart {
  kind: 'text';
  /** As the source wrote it; the renderer tidies. */
  text: string;
  /** The whole user turn arrived as one string, which may hold teammate delivery frames. */
  delivered?: true;
}

export interface ToolCallPart {
  kind: 'toolCall';
  /** '' when the source gave the call no id. */
  callId: string;
  /** The provider's own tool name. */
  tool: string;
  /** The feed row's text, e.g. `Bash(npm test)`. */
  label: string;
  edits?: FileEdit[];
  /** Present, even if empty, when the call creates a subagent. */
  dispatch?: Dispatch;
}

export interface ToolResultPart {
  kind: 'toolResult';
  /** '' when the source did not say which call it answers. */
  callId: string;
  /** As the source wrote it; the renderer tidies. */
  text: string;
  error?: true;
  /** An answered question prompt. */
  answers?: { header: string; answer: string }[];
  /** What the result says about a dispatch. */
  spawn?: SpawnOutcome;
}

export type Part = TextPart | ToolCallPart | ToolResultPart;

export type FileEdit =
  | { path: string; before: string; after: string }
  | { path: string; content: string }
  | { path: string; unifiedDiff: string };

export interface Dispatch {
  name?: string;
  description?: string;
  agentType?: string;
  model?: string;
}

export interface SpawnOutcome {
  agentId?: string;
  /** Launched in the background: this result is not the return. */
  launched?: true;
  /** The call turned out to create a teammate or a workflow run. */
  notSubagent?: true;
}

export interface SubagentNotice {
  /** The dispatching call. One of `callId` and `agentId` is set. */
  callId?: string;
  agentId?: string;
  summary?: string;
  failed?: true;
}

export interface ModelCall {
  /** Dedupe key for a call written more than once while streaming. */
  id: string;
  tokens: Tokens;
}

export interface Tokens {
  /** Fresh input only. Cached tokens are never counted here. */
  input: number;
  /** Includes reasoning. */
  output: number;
  /** A subset of `output`, informational. */
  reasoning?: number;
  cacheRead: number;
  cacheWrite: number;
  /** The long-retention subset of `cacheWrite`. */
  cacheWriteLong?: number;
  webSearches?: number;
}
