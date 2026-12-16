import type { Subagent, SubagentState, SubagentTree } from './domain';
import type { SessionRecord } from './record';
import { contextOccupancy, tokensOf, totalCost, usageRecordsOf, type UsageRecord } from './usage';
import { splitTok, type TokenSplit } from './cost';

/**
 * The read model behind `TeamState.subagents`, built from the only two files a
 * subagent leaves behind:
 *
 *   the PARENT's transcript   the dispatching call, its result, and the notice
 *                             that closes a background launch — the spine, and
 *                             all a subagent whose sidecar never landed will
 *                             ever have
 *   its OWN transcript        `<session>/subagents/agent-<agentId>.jsonl`, every
 *                             record a sidechain — what it spent, what it
 *                             called, what it last said
 *
 * plus `agent-<agentId>.meta.json`, whose `toolUseId` is the join between them.
 *
 * NOT a roster contract. A subagent never enters `config.json` `members[]` and
 * must never be drawn as a teammate; ingest/hooks.ts keeps them out of
 * `members[]` deliberately and that stays true.
 */

/** How much of a returned result travels. Long enough to read, short enough that a fan-out of twenty still fits one frame. */
export const SUBAGENT_SUMMARY_CAP = 400;

/** The ids of the dispatching calls an assistant record makes. */
export function dispatchIdsOf(rec: SessionRecord): string[] {
  if (rec.role !== 'assistant') return [];
  return rec.parts.flatMap((p) => (p.kind === 'toolCall' && p.dispatch && p.callId ? [p.callId] : []));
}

/** The ids of the calls a user record's tool results answer. */
export function resultIdsOf(rec: SessionRecord): string[] {
  if (rec.role !== 'user') return [];
  return rec.parts.flatMap((p) => (p.kind === 'toolResult' && p.callId ? [p.callId] : []));
}


/**
 * One dispatching call as its PARENT recorded it. Everything here is
 * readable from the parent alone, which is what makes it the spine of the tree
 * rather than one more optional source.
 */
export interface SubagentSpawn {
  toolUseId: string;
  /** The parent record that dispatched it — one turn's calls are a fan-out. */
  siblingGroup: string;
  queuedAt: number;
  name?: string;
  description?: string;
  agentType?: string;
  model?: string;
  /** Reported by a background launch's own result, which is not a return. */
  agentId?: string;
  returnedAt?: number;
  returnedSummary?: string;
  failed?: boolean;
}

/**
 * What one subagent's own transcript adds, folded rather than stored: the
 * records themselves are not kept — a fan-out of twenty would put twenty whole
 * transcripts through the log — so this is the whole of what a drain leaves
 * behind, cumulative and last-wins.
 */
export interface SubagentDigest {
  /** Records folded so far. 0 is the difference between queued and running. */
  records: number;
  startedAt?: number;
  lastAt?: number;
  tokens: number;
  /**
   * What those records cost at list price, each on the model it reports.
   * Absent in a log written before the digest priced itself; a reader then
   * derives a figure and says so.
   */
  costUsd?: number;
  /** Absent in a log written before the digest recorded it, like `costUsd`. */
  tokenSplit?: TokenSplit;
  toolCalls: number;
  contextTokens: number;
  summary?: string;
  /** Its own dispatches — this is what makes the tree nest to any depth. */
  spawns: SubagentSpawn[];
}

/**
 * The mutable state behind a digest, one per transcript FILE. Kept by the
 * ingest across drains because a transcript arrives in chunks: a dispatch and
 * its result routinely land in different reads, and `usage` has to survive
 * between them so a re-read cannot bill a message id twice.
 */
export interface SubagentFold {
  records: number;
  startedAt?: number;
  lastAt?: number;
  toolCalls: number;
  contextTokens: number;
  summary?: string;
  /** messageId -> the best record seen, the rule `dedupeUsage` applies. */
  usage: Map<string, UsageRecord>;
  spawns: SubagentSpawn[];
  /** toolUseId -> its index in `spawns`, so a later result finds its own call. */
  at: Map<string, number>;
}

export function emptySubagentFold(): SubagentFold {
  return {
    records: 0,
    toolCalls: 0,
    contextTokens: 0,
    usage: new Map(),
    spawns: [],
    at: new Map(),
  };
}

export function digestOf(fold: SubagentFold): SubagentDigest {
  return {
    records: fold.records,
    startedAt: fold.startedAt,
    lastAt: fold.lastAt,
    tokens: tokensOf([...fold.usage.values()]),
    costUsd: totalCost([...fold.usage.values()]),
    tokenSplit: splitTok([...fold.usage.values()]),
    toolCalls: fold.toolCalls,
    contextTokens: fold.contextTokens,
    summary: fold.summary,
    spawns: fold.spawns,
  };
}

/** The dispatch and the answer to one, as read off a single record. */
export type SpawnEvent =
  | { kind: 'dispatch'; spawn: SubagentSpawn }
  /**
   * The dispatch turned out not to be a subagent at all. One `Agent` call can
   * spawn a TEAMMATE or launch a WORKFLOW RUN, and only its result says
   * which — so a dispatch is provisional until the answer comes back.
   */
  | { kind: 'retract'; toolUseId: string }
  | {
      kind: 'update';
      /** Empty when the record named the subagent by {@link SpawnEvent.agentId} instead. */
      toolUseId: string;
      agentId?: string;
      returnedAt?: number;
      /**
       * The result's text as written, flattened only once it is known to
       * belong to a dispatch — every Bash result in the transcript reaches this
       * branch, and flattening each of them is the one cost that would matter
       * at four publishes a second.
       */
      content?: string;
      returnedSummary?: string;
      failed?: boolean;
    };

function cap(s: string): string {
  if (s.length <= SUBAGENT_SUMMARY_CAP) return s;
  // A bare slice can leave a lone high surrogate, which the browser paints as
  // U+FFFD — the same guard transcript.ts's capText applies.
  return `${s.slice(0, SUBAGENT_SUMMARY_CAP - 1).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

function flatten(content: unknown): string {
  if (typeof content === 'string') return content.replace(/\s+/g, ' ').trim();
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (block && typeof block === 'object') {
          const text = (block as { text?: unknown }).text;
          if (typeof text === 'string') return text;
        }
        return '';
      })
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return '';
}

/**
 * What one record says about subagent dispatches. Empty for the overwhelming
 * majority of records, which is what makes it cheap enough to run over every
 * record of every publish.
 */
export function spawnEventsOf(rec: SessionRecord): SpawnEvent[] {
  const events: SpawnEvent[] = [];
  if (rec.ts === undefined) return events;
  const ts = rec.ts;

  for (const notice of rec.notices ?? []) {
    events.push({
      kind: 'update',
      // Empty when the notice names its subagent by agent id instead; resolved in applySpawnEvents.
      toolUseId: notice.callId ?? '',
      ...(notice.agentId ? { agentId: notice.agentId } : {}),
      returnedAt: ts,
      ...(notice.summary ? { returnedSummary: cap(notice.summary) } : {}),
      ...(notice.failed ? { failed: true } : {}),
    });
  }

  for (const part of rec.parts) {
    if (rec.role === 'assistant' && part.kind === 'toolCall' && part.dispatch) {
      if (!part.callId || !rec.id) continue;
      events.push({
        kind: 'dispatch',
        spawn: { toolUseId: part.callId, siblingGroup: rec.id, queuedAt: ts, ...part.dispatch },
      });
    } else if (rec.role === 'user' && part.kind === 'toolResult' && part.callId) {
      // A teammate has a roster row of its own and a run has its own console
      // mode, so either one left in this tree would be a second, wrong copy.
      if (part.spawn?.notSubagent) {
        events.push({ kind: 'retract', toolUseId: part.callId });
        continue;
      }
      const agentId = part.spawn?.agentId;
      events.push({
        kind: 'update',
        toolUseId: part.callId,
        ...(agentId ? { agentId } : {}),
        // '""' is what the adapter writes for a result with no content, which has never had a summary.
        ...(part.spawn?.launched
          ? {}
          : { returnedAt: ts, content: part.text === '""' ? '' : part.text, failed: part.error === true }),
      });
    }
  }
  return events;
}


/**
 * Applies what a record said. An update for a dispatch we do not hold is
 * DROPPED rather than promoted to a spawn of its own: without the call
 * there is no queue time and no sibling group, and a row with neither is not a
 * dispatch the tree can place.
 */
export function applySpawnEvents(fold: SubagentFold, events: readonly SpawnEvent[]): void {
  for (const event of events) {
    if (event.kind === 'dispatch') {
      if (fold.at.has(event.spawn.toolUseId)) continue;
      fold.at.set(event.spawn.toolUseId, fold.spawns.length);
      fold.spawns.push(event.spawn);
      continue;
    }
    if (event.kind === 'retract') {
      const gone = fold.at.get(event.toolUseId);
      if (gone === undefined) continue;
      fold.spawns.splice(gone, 1);
      // Every index after the hole moved. A retraction happens once per
      // teammate spawn against a handful of dispatches, so rebuilding beats
      // carrying a tombstone every reader would have to know to skip.
      fold.at.clear();
      fold.spawns.forEach((s, i) => fold.at.set(s.toolUseId, i));
      continue;
    }
    // An agentId-only update — the resumed-session sweep — has no tool-use id
    // to look up, so it is matched against the dispatch that already learned
    // its agentId from its own launch result.
    const at =
      fold.at.get(event.toolUseId) ??
      (event.agentId !== undefined
        ? fold.spawns.findIndex((sp) => sp.agentId === event.agentId)
        : -1);
    if (at === undefined || at < 0) continue;
    const spawn = fold.spawns[at];
    if (event.agentId) spawn.agentId = event.agentId;
    if (event.returnedAt !== undefined) spawn.returnedAt = event.returnedAt;
    if (event.failed) spawn.failed = true;
    const summary = event.returnedSummary ?? (event.content === undefined ? undefined : flatten(event.content));
    if (summary) spawn.returnedSummary = cap(summary);
  }
}

/** Every dispatch one transcript made, in order, with whatever closed it. */
export function spawnsOf(records: readonly SessionRecord[]): SubagentSpawn[] {
  const fold = emptySubagentFold();
  for (const rec of records) applySpawnEvents(fold, spawnEventsOf(rec));
  return fold.spawns;
}

/** A record that moves the context figure — see `contextOccupancy`. */
function bearsContext(rec: SessionRecord): boolean {
  if (rec.compaction !== undefined) return true;
  return rec.role === 'assistant' && !rec.flags?.apiError && rec.call != null;
}

/**
 * Folds one drain of a subagent's own transcript. Chunk-order independent by
 * construction: every field is a min, a max, a running total or a last-wins,
 * so reading a file in one go and reading it a record at a time agree.
 */
export function foldSubagentRecords(fold: SubagentFold, records: readonly SessionRecord[]): void {
  let moved = false;
  for (const rec of records) {
    fold.records++;
    if (rec.ts !== undefined) {
      if (fold.startedAt === undefined || rec.ts < fold.startedAt) fold.startedAt = rec.ts;
      if (fold.lastAt === undefined || rec.ts > fold.lastAt) fold.lastAt = rec.ts;
    }
    if (rec.role === 'assistant') {
      for (const part of rec.parts) {
        if (part.kind === 'toolCall') fold.toolCalls++;
        else if (part.kind === 'text' && part.text.trim()) {
          // Last one wins: the final thing a subagent says is its report.
          fold.summary = cap(part.text.replace(/\s+/g, ' ').trim());
        }
      }
    }
    if (bearsContext(rec)) moved = true;
    applySpawnEvents(fold, spawnEventsOf(rec));
  }

  for (const u of usageRecordsOf(records)) {
    const best = fold.usage.get(u.messageId);
    if (!best || u.tokens.output > best.tokens.output) fold.usage.set(u.messageId, u);
  }
  // Only when this chunk actually holds the newest context-bearing record —
  // `contextOccupancy` of a chunk that holds none is 0, which would erase a
  // figure the file already established.
  if (moved) fold.contextTokens = contextOccupancy(records);
}

/** What a subagent's own transcript and sidecar add to the call that made it. */
export interface SubagentMeta {
  name?: string;
  agentType?: string;
  model?: string;
  description?: string;
}

export interface SubagentFacts {
  agentId?: string;
  meta?: SubagentMeta;
  digest?: SubagentDigest;
}

function stateOf(spawn: SubagentSpawn, digest: SubagentDigest | undefined): SubagentState {
  if (spawn.failed) return 'failed';
  if (spawn.returnedAt !== undefined) return 'returned';
  // Records of its own are the only proof it ever started. A sidecar is not:
  // it is written at spawn time, before the agent has read its prompt.
  return digest && digest.records > 0 ? 'running' : 'queued';
}

function nodesOf(
  spawns: readonly SubagentSpawn[],
  agent: string,
  parent: string,
  depth: number,
  facts: ReadonlyMap<string, SubagentFacts>,
  seen: Set<string>,
): Subagent[] {
  const out: Subagent[] = [];
  for (let i = 0; i < spawns.length; i++) {
    const spawn = spawns[i];
    // A log an operator has hand-edited, or a toolUseId reused across two
    // parents, would otherwise recurse until the stack gives out.
    if (seen.has(spawn.toolUseId)) continue;
    seen.add(spawn.toolUseId);

    const found = facts.get(spawn.toolUseId);
    const digest = found?.digest;
    const started = digest && digest.records > 0 ? digest.startedAt : undefined;
    const node: Subagent = {
      toolUseId: spawn.toolUseId,
      name:
        found?.meta?.name ??
        spawn.name ??
        spawn.description ??
        found?.agentId ??
        spawn.agentId ??
        spawn.toolUseId,
      agent,
      parent,
      depth,
      spawnIndex: i,
      siblingGroup: spawn.siblingGroup,
      state: stateOf(spawn, digest),
      queuedAt: spawn.queuedAt,
      children: nodesOf(digest?.spawns ?? [], agent, spawn.toolUseId, depth + 1, facts, seen),
    };

    const agentId = found?.agentId ?? spawn.agentId;
    const agentType = found?.meta?.agentType ?? spawn.agentType;
    const model = found?.meta?.model ?? spawn.model;
    const description = spawn.description ?? found?.meta?.description;
    if (agentId) node.agentId = agentId;
    if (agentType) node.agentType = agentType;
    if (model) node.model = model;
    if (description) node.description = description;
    if (started !== undefined) node.startedAt = started;
    if (spawn.returnedAt !== undefined) {
      node.returnedAt = spawn.returnedAt;
      // From its first record when we have its transcript, from the dispatch
      // otherwise — the two differ by the time it waited for a slot.
      node.durationMs = spawn.returnedAt - (started ?? spawn.queuedAt);
    }
    if (spawn.returnedSummary) node.returnedSummary = spawn.returnedSummary;
    if (digest && digest.records > 0) {
      node.tokens = digest.tokens;
      if (digest.costUsd !== undefined) node.costUsd = digest.costUsd;
      if (digest.tokenSplit) node.tokenSplit = digest.tokenSplit;
      node.toolCalls = digest.toolCalls;
      node.contextTokens = digest.contextTokens;
      if (!node.returnedSummary && digest.summary) node.returnedSummary = digest.summary;
    }
    out.push(node);
  }
  return out;
}

/**
 * The whole tree, keyed by the roster agent that dispatched each root.
 *
 * An agent that dispatched nothing is left OUT rather than mapped to an empty
 * array: "no subagents" is the ordinary case for most of a roster, and an empty
 * array per agent is a frame paying for a fact nobody draws.
 */
export function buildSubagentTree(
  roots: ReadonlyArray<{ agent: string; spawns: readonly SubagentSpawn[] }>,
  facts: ReadonlyMap<string, SubagentFacts>,
): SubagentTree {
  const tree: SubagentTree = {};
  for (const root of roots) {
    const nodes = nodesOf(root.spawns, root.agent, root.agent, 1, facts, new Set());
    if (nodes.length > 0) tree[root.agent] = nodes;
  }
  return tree;
}

/** Every subagent in a tree's list, at every depth — a nested dispatch is still activity. */
export function flattenSubagents(subagents: readonly Subagent[]): Subagent[] {
  return subagents.flatMap((s) => [s, ...flattenSubagents(s.children)]);
}
