import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStore, type Store, type StoredEvent } from './store';
import { startFileIngest, type IngestPaths } from './ingest/files';
import { project, transcriptHistory } from './project';
import { foldWorkflows } from './workflow';

// The projected state of the repo's fixtures, saved before the record pipeline
// was moved onto SessionRecord. It goes through the real ingest so that nothing
// here names a record type: the refactor must leave these files byte-identical.

const FIXTURES = path.resolve(process.cwd(), 'fixtures');
const SNAPSHOTS = path.resolve(process.cwd(), 'src/server/__snapshots__/characterisation');
const SLUG = '-Users-alanoliv-code-team8';
const TEAM = 'session-98b0b4a7';
const LEAD_SESSION = '98b0b4a7-3206-455b-aaf6-a5a81ad1e283';
// After every fixture record, so no agent reads as stale against the wall clock.
const NOW = Date.parse('2027-01-01T00:00:00Z');
const FILE_TIME = new Date('2026-06-01T00:00:00Z');

let home: string;
let store: Store;
let paths: IngestPaths;

const fixture = <T>(name: string): T => JSON.parse(readFileSync(path.join(FIXTURES, name), 'utf8')) as T;
const jsonl = (records: unknown[]) => records.map((r) => `${JSON.stringify(r)}\n`).join('');
const agentDir = () => path.join(paths.projects, SLUG, LEAD_SESSION, 'subagents');

beforeEach(async () => {
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'claude-home-'));
  paths = {
    projects: path.join(home, 'projects'),
    teams: path.join(home, 'teams'),
    tasks: path.join(home, 'tasks'),
    sessions: path.join(home, 'sessions'),
    statusLines: path.join(home, 'session-deck', 'status'),
  };
  for (const p of Object.values(paths)) await fs.mkdir(p, { recursive: true });
  store = openStore(path.join(home, 'events.db'));

  await fs.mkdir(path.join(paths.teams, TEAM, 'inboxes'), { recursive: true });
  await fs.mkdir(path.join(paths.tasks, TEAM), { recursive: true });
  await fs.mkdir(agentDir(), { recursive: true });
  await fs.copyFile(path.join(FIXTURES, 'config-4-members.json'), path.join(paths.teams, TEAM, 'config.json'));
  const tasks = fixture<unknown[]>('tasks.json');
  for (const [i, task] of tasks.entries()) {
    await fs.writeFile(path.join(paths.tasks, TEAM, `${i + 1}.json`), JSON.stringify(task));
  }
  const snapshots = fixture<Array<{ path: string; entries: unknown[] }>>('inbox-snapshots.json');
  await fs.writeFile(path.join(paths.teams, TEAM, 'inboxes', 'team-lead.json'), JSON.stringify(snapshots[3].entries));
  await fs.writeFile(
    path.join(paths.sessions, `${LEAD_SESSION}.json`),
    JSON.stringify({ sessionId: LEAD_SESSION, gitBranch: 'HEAD' }),
  );
});

afterEach(async () => {
  store.close();
  await fs.rm(home, { recursive: true, force: true });
});

async function freezeFileTimes(dir: string): Promise<void> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await freezeFileTimes(full);
    else await fs.utimes(full, FILE_TIME, FILE_TIME);
  }
}

async function ingestAll(): Promise<StoredEvent[]> {
  await freezeFileTimes(home);
  // fs.watch replays the setup's own writes for a moment after it starts; let them pass first.
  await new Promise((r) => setTimeout(r, 300));
  const ingest = startFileIngest(store, { paths, teamName: TEAM, leadSessionId: LEAD_SESSION, sweepIntervalMs: 0 });
  try {
    await new Promise((r) => setTimeout(r, 300));
    await ingest.sweep();
  } finally {
    ingest.close();
  }
  return store.replay();
}

// The temp home is the only thing that differs between two runs.
// claimed/closed marks carry the task event's append time, which is the wall clock.
function stable(value: unknown): string {
  const dropAppendTime = function (this: { kind?: string }, key: string, v: unknown) {
    return key === 'ts' && (this.kind === 'claimed' || this.kind === 'closed') ? '<append-time>' : v;
  };
  return JSON.stringify(value, dropAppendTime, 2).split(home).join('<home>');
}

describe('characterisation of the record pipeline', () => {
  it('a team of three teammates and a lead', async () => {
    const sidecars = fixture<Array<{ name: string; agentId?: string }>>('meta-sidecars.json');
    for (const [name, id] of [
      ['probe-alpha', 'aprobe-alpha-84fd551b27de6433'],
      ['probe-bravo', 'aprobe-bravo-babf58016882bc72'],
      ['probe-charlie', 'aprobe-charlie-12ee4cb1ed35cf7c'],
    ]) {
      await fs.copyFile(
        path.join(FIXTURES, `transcript-agent-${id}.jsonl`),
        path.join(agentDir(), `agent-${id}.jsonl`),
      );
      await fs.writeFile(
        path.join(agentDir(), `agent-${id}.meta.json`),
        JSON.stringify(sidecars.find((s) => s.name === name)),
      );
    }
    const digest = fixture<Array<{ timestamp: string; frames: string[] }>>('lead-transcript-teammate-frames.json');
    const leadRecords: unknown[] = digest
      .filter((r) => r.frames.length)
      .map((r, i) => ({
        type: 'user',
        uuid: `lead-${i}`,
        timestamp: r.timestamp,
        message: { role: 'user', content: r.frames.join('\n') },
      }));
    const after = (s: number) => new Date(Date.parse(digest[digest.length - 1].timestamp) + s * 1000).toISOString();
    leadRecords.push(
      { type: 'assistant', uuid: 'lead-edit', timestamp: after(1), message: { role: 'assistant', id: 'msg_lead_edit', model: 'claude-opus-5-5',
          usage: { input_tokens: 12, output_tokens: 40, cache_read_input_tokens: 9000, cache_creation_input_tokens: 300, cache_creation: { ephemeral_1h_input_tokens: 100 } },
          content: [{ type: 'text', text: 'Renaming the helper.' },
                    { type: 'tool_use', id: 'toolu_edit', name: 'Edit', input: { file_path: '/repo/src/a.ts', old_string: 'const a = 1;\nconst b = 2;\n', new_string: 'const a = 1;\nconst c = 3;\nconst b = 2;\n' } }] } },
      { type: 'user', uuid: 'lead-edit-result', timestamp: after(2), toolUseResult: { filePath: '/repo/src/a.ts' },
        message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_edit', content: 'The file /repo/src/a.ts has been updated.' }] } },
      { type: 'assistant', uuid: 'lead-write', timestamp: after(3), message: { role: 'assistant', id: 'msg_lead_write', model: 'claude-opus-5-5',
          usage: { input_tokens: 5, output_tokens: 20, cache_read_input_tokens: 9300 },
          content: [{ type: 'tool_use', id: 'toolu_write', name: 'Write', input: { file_path: '/repo/notes.md', content: '# Notes\n\none\ntwo\n' } }] } },
      { type: 'user', uuid: 'lead-write-result', timestamp: after(4), toolUseResult: { type: 'create' },
        message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_write', content: 'boom: permission denied', is_error: true }] } },
    );
    await fs.writeFile(path.join(paths.projects, SLUG, `${LEAD_SESSION}.jsonl`), jsonl(leadRecords));

    const events = await ingestAll();
    const state = project(events, false, NOW);
    const history = Object.fromEntries(state.agents.map((a) => [a.name, transcriptHistory(events, a.name)]));
    await expect(stable({ state, history })).toMatchFileSnapshot(path.join(SNAPSHOTS, 'team.json'));
  });

  it('a lead that fans out to nested subagents', async () => {
    const tree = fixture<{
      parent: { records: unknown[] };
      subagents: Array<{ agentId: string; meta: Record<string, unknown>; records: unknown[] }>;
    }>('subagent-tree.json');
    await fs.writeFile(path.join(paths.projects, SLUG, `${LEAD_SESSION}.jsonl`), jsonl(tree.parent.records));
    for (const sub of tree.subagents) {
      await fs.writeFile(path.join(agentDir(), `agent-${sub.agentId}.jsonl`), jsonl(sub.records));
      await fs.writeFile(path.join(agentDir(), `agent-${sub.agentId}.meta.json`), JSON.stringify(sub.meta));
    }

    const events = await ingestAll();
    const state = project(events, false, NOW);
    const history = transcriptHistory(events, 'team-lead');
    await expect(stable({ state, history })).toMatchFileSnapshot(path.join(SNAPSHOTS, 'subagents.json'));
  });

  it('a workflow run and what its agents spent', async () => {
    const usage = fixture<{ runId: string; agents: Record<string, unknown[]> }>('workflow-agent-usage.json');
    const runDir = path.join(agentDir(), 'workflows', 'wf_d36b25c0-f96');
    await fs.mkdir(runDir, { recursive: true });
    for (const [agentId, records] of Object.entries(usage.agents)) {
      await fs.writeFile(path.join(runDir, `agent-${agentId}.jsonl`), jsonl(records));
    }

    await fs.mkdir(path.join(paths.projects, SLUG, LEAD_SESSION, 'workflows'), { recursive: true });
    await fs.copyFile(
      path.join(FIXTURES, 'workflow-run.json'),
      path.join(paths.projects, SLUG, LEAD_SESSION, 'workflows', 'wf_d36b25c0-f96.json'),
    );

    const events = await ingestAll();
    const usageRows = events.filter((e) => e.kind === 'workflow-usage').map((e) => e.payload);
    const runs = foldWorkflows(events);
    await expect(stable({ usage: usageRows.at(-1), runs })).toMatchFileSnapshot(path.join(SNAPSHOTS, 'workflow.json'));
  });
});
