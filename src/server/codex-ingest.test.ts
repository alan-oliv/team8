import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStore, type Store, type StoredEvent } from './store';
import { startFileIngest, type IngestPaths } from './ingest/files';
import { project } from './project';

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

async function ingestAll(): Promise<StoredEvent[]> {
  // fs.watch replays the setup's own writes for a moment after it starts; let them pass first.
  await new Promise((r) => setTimeout(r, 300));
  const ingest = startFileIngest(store, {
    paths,
    leadSessionId: LEAD,
    sessionOnly: true,
    adoptExistingTeams: false,
    sweepIntervalMs: 0,
    codex: { sessionsRoot, sessionId: LEAD, rollout: rolloutOf('11-42-42', LEAD) },
  });
  try {
    await new Promise((r) => setTimeout(r, 300));
    await ingest.sweep();
    // The subagent is adopted once the lead's spawn has been read, which is a sweep later.
    await ingest.sweep();
  } finally {
    ingest.close();
  }
  return store.replay();
}

const stable = (value: unknown): string => JSON.stringify(value, null, 2).split(home).join('<home>');

describe('a Codex session through the ingest', () => {
  it('shows the lead stream, one subagent in the trace, and a cost', async () => {
    const events = await ingestAll();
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

  it('reads no Codex file when the session it follows is not a Codex one', async () => {
    await new Promise((r) => setTimeout(r, 300));
    const ingest = startFileIngest(store, { paths, leadSessionId: LEAD, sessionOnly: true, adoptExistingTeams: false, sweepIntervalMs: 0 });
    await ingest.sweep();
    ingest.close();
    expect(store.replay().filter((e) => e.kind === 'transcript')).toEqual([]);
  });
});
