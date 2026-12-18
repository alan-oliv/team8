import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStore, type Store, type StoredEvent } from './store';
import { startFileIngest, type IngestPaths } from './ingest/files';
import { project } from './project';
import type { Tokens } from '../shared/record';
import type { TeamState } from '../shared/domain';
import { totalCost } from '../shared/usage';

// A real Codex session, a lead that spawns one subagent, through the real ingest.

const FIXTURES = path.resolve(process.cwd(), 'fixtures/codex');
const SNAPSHOTS = path.resolve(process.cwd(), 'src/server/__snapshots__/codex-ingest');
const LEAD = '01a27f4e-394b-7e22-9f96-c40f9dc7dbcb';
const SUB = '01a27f4e-4c08-7d51-be2d-d1531d5ed4b7';
const OTHER = '01a27f77-2a1f-73a2-880c-36fae453e4fb';
const NOW = Date.parse('2027-01-01T00:00:00Z');
const FILE_TIME = new Date('2026-12-16T16:00:00Z');

let home: string;
let store: Store;
let paths: IngestPaths;
let sessionsRoot: string;
let day: string;
const rolloutOf = (stamp: string, id: string) => path.join(day, `rollout-2026-12-16T${stamp}-${id}.jsonl`);

beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-ingest-'));
  paths = {
    projects: path.join(home, 'claude', 'projects'),
    teams: path.join(home, 'claude', 'teams'),
    tasks: path.join(home, 'claude', 'tasks'),
    sessions: path.join(home, 'claude', 'sessions'),
    statusLines: path.join(home, 'claude', 'session-deck', 'status'),
  };
  for (const p of Object.values(paths)) await fs.mkdir(p, { recursive: true });
  sessionsRoot = path.join(home, 'codex', 'sessions');
  day = path.join(sessionsRoot, '2026', '12', '16');
  await fs.mkdir(day, { recursive: true });
  await fs.copyFile(path.join(FIXTURES, 'lead-spawn.jsonl'), rolloutOf('11-42-42', LEAD));
  await fs.copyFile(path.join(FIXTURES, 'subagent.jsonl'), rolloutOf('11-42-47', SUB));
  // Another Codex session written the same day: never this session's.
  await fs.copyFile(path.join(FIXTURES, 'lead-patch.jsonl'), rolloutOf('12-27-26', OTHER));
  for (const f of await fs.readdir(day)) await fs.utimes(path.join(day, f), FILE_TIME, FILE_TIME);
  store = openStore(path.join(home, 'events.db'));
});

afterEach(async () => {
  store.close();
  await fs.rm(home, { recursive: true, force: true });
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const open = (carry?: Carry) =>
  startFileIngest(store, {
    paths,
    leadSessionId: LEAD,
    sessionOnly: true,
    adoptExistingTeams: false,
    sweepIntervalMs: 0,
    codex: { sessionsRoot, sessionId: LEAD, rollout: rolloutOf('11-42-42', LEAD) },
    ...carry,
  });
type Carry = ReturnType<ReturnType<typeof startFileIngest>['close']>;

async function ingestAll(carry?: Carry): Promise<{ events: StoredEvent[]; carry: Carry }> {
  // fs.watch replays the setup's own writes for a moment after it starts; let them pass first.
  await wait(300);
  const ingest = open(carry);
  let next: Carry;
  try {
    await wait(300);
    await ingest.sweep();
    // The subagent is adopted once the lead's spawn has been read, which is a sweep later.
    await ingest.sweep();
  } finally {
    next = ingest.close();
  }
  return { events: store.replay(), carry: next };
}

const stable = (value: unknown): string => JSON.stringify(value, null, 2).split(home).join('<home>');

const usageTemplate = readFileSync(path.join(FIXTURES, 'lead-spawn.jsonl'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l) as { timestamp: string; ordinal: number; payload: { response_id?: string; usage?: Record<string, number> } })
  .find((l) => l.payload.usage)!;
const usageLine = (ordinal: number, id: string, tokens: Tokens) =>
  `${JSON.stringify({
    ...usageTemplate,
    timestamp: '2026-12-16T14:43:00.000Z',
    ordinal,
    payload: {
      ...usageTemplate.payload,
      response_id: id,
      usage: {
        input_tokens: tokens.input + tokens.cacheRead,
        cached_input_tokens: tokens.cacheRead,
        cache_write_input_tokens: 0,
        output_tokens: tokens.output,
        reasoning_output_tokens: 0,
      },
    },
  })}\n`;
const textLine = (ordinal: number, role: 'user' | 'assistant', text: string) =>
  `${JSON.stringify({
    timestamp: '2026-12-16T15:28:00.000Z',
    ordinal,
    type: 'response_item',
    payload: { type: 'message', role, content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }] },
  })}\n`;
const EXTRA: Tokens = { input: 500, output: 70, cacheRead: 22000, cacheWrite: 0 };
const EXTRA_2: Tokens = { input: 300, output: 40, cacheRead: 23000, cacheWrite: 0 };
const costOfCall = (tokens: Tokens) => totalCost([{ messageId: 'x', model: 'gpt-6.1-terra', tokens }]);
const fresh = (t: Tokens) => t.input + t.output + t.cacheWrite;
const subagentOf = (state: TeamState) => Object.values(state.subagents ?? {}).flat()[0];

describe('a Codex session through the ingest', () => {
  it('shows the lead stream, one subagent in the trace, and a cost', async () => {
    const { events } = await ingestAll();
    const state = project(events, false, NOW);

    const lead = state.agents.find((a) => a.name === 'team-lead')!;
    const said = lead.transcript.map((l) => l.text).join('\n');
    expect(said).toContain('Spawn exactly one subagent');
    expect(said).toContain('The subagent reported one file');
    expect(said).not.toContain('change the word probe');

    const spawned = Object.values(state.subagents ?? {}).flat();
    expect(spawned).toHaveLength(1);
    expect(spawned[0]).toMatchObject({ name: 'list_files', agentId: SUB });

    expect(lead.costUsd).toBeGreaterThan(0);
    const transcripts = events.filter((e) => e.kind === 'transcript');
    expect(new Set(transcripts.map((e) => e.agent))).toEqual(new Set(['team-lead']));

    await expect(stable(state)).toMatchFileSnapshot(path.join(SNAPSHOTS, 'session.json'));
  });

  it('a return to the session reads it whole again, and counts nothing twice', async () => {
    const first = await ingestAll();
    const before = project(first.events, false, NOW);
    const leadBefore = before.agents.find((a) => a.name === 'team-lead')!;
    const subBefore = subagentOf(before);

    await fs.appendFile(rolloutOf('11-42-47', SUB), usageLine(36, 'resp_sub_extra', EXTRA));
    await fs.appendFile(rolloutOf('11-42-42', LEAD), usageLine(34, 'resp_lead_extra', EXTRA_2));

    const { events } = await ingestAll(first.carry);
    const state = project(events, false, NOW);
    const lead = state.agents.find((a) => a.name === 'team-lead')!;
    const sub = subagentOf(state);

    // Its two calls and the appended one: the re-read's copies of the two are not counted again.
    expect(sub.tokens).toBe(subBefore.tokens! + fresh(EXTRA));
    expect(sub.costUsd).toBeCloseTo(subBefore.costUsd! + costOfCall(EXTRA), 10);
    expect(lead.costUsd).toBeCloseTo(leadBefore.costUsd + costOfCall(EXTRA_2), 10);
    const ids = lead.transcript.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(lead.transcript).toHaveLength(leadBefore.transcript.length);
  });

  it('reads this session\'s rollouts as they are written, and never another session\'s', async () => {
    await wait(300);
    const ingest = open();
    try {
      await wait(300);
      // Written before the lead's spawn has been read: the watcher reaches the subagent before it is adopted.
      await fs.appendFile(rolloutOf('11-42-47', SUB), usageLine(36, 'resp_sub_early', EXTRA));
      await fs.appendFile(rolloutOf('12-27-26', OTHER), textLine(30, 'user', 'OTHER typed this early'));
      await wait(500);
      await ingest.sweep();
      await fs.appendFile(rolloutOf('11-42-47', SUB), usageLine(37, 'resp_sub_late', EXTRA_2));
      await fs.appendFile(rolloutOf('12-27-26', OTHER), textLine(31, 'assistant', 'OTHER said this late'));
      await wait(500);
      await ingest.sweep();
    } finally {
      ingest.close();
    }
    const events = store.replay();
    expect(JSON.stringify(events)).not.toContain('OTHER');
    const sub = subagentOf(project(events, false, NOW));
    expect(sub).toMatchObject({ name: 'list_files', agentId: SUB });
    expect(sub.tokens).toBe(1673 + fresh(EXTRA) + fresh(EXTRA_2));
  });

  it('reads no Codex file when the session it follows is not a Codex one', async () => {
    await new Promise((r) => setTimeout(r, 300));
    const ingest = startFileIngest(store, { paths, leadSessionId: LEAD, sessionOnly: true, adoptExistingTeams: false, sweepIntervalMs: 0 });
    await ingest.sweep();
    ingest.close();
    expect(store.replay().filter((e) => e.kind === 'transcript')).toEqual([]);
  });
});
