import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { openStore, type Store, type EventKind, type StoredEvent } from './store';
import { project, transcriptHistory, transcriptLineText } from './project';
import { startFileIngest, type FileIngest } from './ingest/files';
import { createHookHandlers } from './ingest/hooks';
import { createPermits } from './control/permits';
import { createOutbox } from './control/outbox';
import { setTeamsRoot } from './control/mailbox';
import { createBriefs } from './brief';
import { createStream, type StreamHub } from './stream';
import { foldWorkflows, modeOf } from './workflow';
import { createBootingServer, createHttpHandler, listen, type SelectTeamOutcome } from './http';
import { createPlanReader } from './plan';
import { readJsonSafe } from './watch/jsonfile';
import { autoTeam, teamOfSession } from './watch';
import { installedVersion, readBuildInfo, withInstalled } from './build-info';
import { recordPathFor, writeConsoleRecord } from './console-record';
import { checkClaudeVersion, readClaudeVersion, runSetup } from './setup';
import { isPidAlive, PLUGIN_DIR, recycledSpares } from './lifecycle';
import { logError, logInfo } from './log';
import { runMeasure } from './measure/cli';
import { codexHome, createCodexSessions, threadNameOf, type CodexSession } from './codex-sessions';
import { metaOf } from '../shared/providers/codex';
import { codexDayDirs } from './ingest/files';
import { runCodexSetup } from './codex-setup';
import type { TeamConfig } from '../shared/roster';
import type { DecidedMode, SessionRow, TeamSummary, TeamState, Watching } from '../shared/domain';

const execFileAsync = promisify(execFile);

export const DEFAULT_PORT = 4823;
/**
 * How recently a team's files must have moved for it to read as live, in the
 * picker and for the `auto` watch.
 */
export const IDLE_GRACE_MS = 10 * 60 * 1000;
/**
 * How often the console checks whether a real team has appeared beside the one
 * it is showing. Short: this is the gap between spawning a teammate and seeing
 * it, and it costs one readdir over ~/.claude/teams.
 */
export const FOLLOW_INTERVAL_MS = 3000;
/** How long a read-only secondary stream outlives its last tab, so a reload does not rebuild its ingest. */
export const SECONDARY_IDLE_MS = 30_000;
/**
 * Follower ticks with no Claude session running before the console stops
 * itself — the backstop for a session killed without its SessionEnd hook; a
 * clean exit stops the console at once (see onSessionEnd). Ten, not one: a
 * `claude` restart is a gap between sidecars, and the wiring tests boot on an
 * empty sessions/ dir and run for up to twenty seconds.
 */
export const IDLE_EXIT_TICKS = 10;

export interface Cli {
  command: 'run' | 'setup' | 'uninstall' | 'measure';
  port: number;
  readOnly: boolean;
  confirm: boolean;
  claudeHome: string;
  settingsPath: string;
  dbPath: string;
  team?: string;
  /**
   * The session whose workflow runs to read. A session that never formed a team
   * has no config.json to discover, so this is the only way to scope its runs —
   * without it the ingest fails closed and workflow mode is unreachable.
   */
  session?: string;
  /**
   * The working copy this console belongs to, the fallback for finding the lead
   * session's files. Defaults to where the process was started, which
   * IS the session's cwd: the plugin launches the server from inside the
   * session that asked for it.
   */
  cwd: string;
  /** measure: print JSON instead of markdown. */
  json: boolean;
  /** measure: only count from this ISO time on. */
  since?: string;
}

export function parseArgs(argv: string[]): Cli {
  let command: Cli['command'] = 'run';
  let port = DEFAULT_PORT;
  let readOnly = false;
  let confirm = false;
  // bin/console-launch.sh already resolves the team config through
  // CLAUDE_CONFIG_DIR, so the server it starts has to agree — otherwise the
  // launcher announces a team the server is not watching.
  let claudeHome = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  // The launcher already knows which team it announced; --team lets it tell
  // the server directly instead of trusting discovery to land on the same one.
  let team: string | undefined;
  let session: string | undefined;
  // Where the process was started, which is the session's own working copy —
  // the plugin launches the server from inside the session that asked for it.
  let cwd = process.cwd();
  let json = false;
  let since: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === 'setup' || arg === 'uninstall' || arg === 'measure') command = arg;
    else if (arg === '--read-only') readOnly = true;
    else if (arg === '--yes') confirm = true;
    else if (arg === '--cwd') cwd = argv[++i];
    else if (arg.startsWith('--cwd=')) cwd = arg.slice('--cwd='.length);
    else if (arg === '--port') port = Number(argv[++i]);
    else if (arg.startsWith('--port=')) port = Number(arg.slice('--port='.length));
    else if (arg === '--claude-home') claudeHome = argv[++i];
    else if (arg.startsWith('--claude-home=')) claudeHome = arg.slice('--claude-home='.length);
    else if (arg === '--team') team = argv[++i];
    else if (arg.startsWith('--team=')) team = arg.slice('--team='.length);
    else if (arg === '--session') session = argv[++i];
    else if (arg.startsWith('--session=')) session = arg.slice('--session='.length);
    else if (arg === '--json') json = true;
    else if (arg === '--since') since = argv[++i];
    else if (arg.startsWith('--since=')) since = arg.slice('--since='.length);
    else if (command === 'measure' && !arg.startsWith('-')) session = arg; // measure <session-id>; the last one wins
  }

  return {
    command,
    port,
    readOnly,
    confirm,
    claudeHome,
    settingsPath: path.join(claudeHome, 'settings.json'),
    dbPath: path.join(claudeHome, 'team8', 'events.db'),
    team,
    session,
    cwd,
    json,
    since,
  };
}

export interface DiscoveredTeam {
  teamName: string;
  leadSessionId: string;
  projectSlug: string;
}

function toDiscovered(config: TeamConfig): DiscoveredTeam {
  const leadCwd = config.members.find((m) => m.agentId === config.leadAgentId)?.cwd ?? '';
  return {
    teamName: config.name,
    leadSessionId: config.leadSessionId,
    projectSlug: leadCwd.replace(/[^a-zA-Z0-9]/g, '-'),
  };
}

export async function discoverTeam(
  teamsRoot: string,
  sessionsRoot: string,
  explicitTeam?: string,
  opts: { session?: string; projectsRoot?: string } = {},
): Promise<DiscoveredTeam | null> {
  if (explicitTeam) {
    // The launcher can name a team before its directory exists at all (it
    // announces before the spawn that creates config.json). Falling through
    // to the scan below would let discovery latch onto a different,
    // already-existing team and never let go — worse than reporting unknown.
    const config = await readJsonSafe<TeamConfig>(path.join(teamsRoot, explicitTeam, 'config.json'));
    return config ? toDiscovered(config) : null;
  }

  const walk = await walkTeams(teamsRoot, sessionsRoot, '', opts.projectsRoot);
  // A named session is shown as itself unless it drives a team — any other
  // team on the machine is somebody else's work.
  const best = opts.session
    ? teamOfSession(walk.teams, walk.drivers, await forkChainOf(opts.projectsRoot, opts.session))
    : autoTeam(walk.teams);
  if (!best) return null;
  const config = await readJsonSafe<TeamConfig>(path.join(teamsRoot, best.name, 'config.json'));
  return config ? toDiscovered(config) : null;
}

/**
 * Session ids whose recorded pid is still running. The file is named for the
 * PID and carries the session id INSIDE it — `sessions/<sessionId>.json` does
 * not exist on a real machine.
 */
interface SessionFacts {
  live: Set<string>;
  /**
   * sessionId -> mid-turn, read from the sidecar's `status` field. A sidecar
   * with no `status` (older Claude Code) is treated as busy, so those
   * sessions keep today's behaviour: live for as long as the pid answers.
   */
  busy: Set<string>;
  /** sessionId -> the conversation name `/branch` writes, used as the row's goal. */
  names: Map<string, string>;
  /**
   * sessionId -> the cwd it STARTED in, never updated when the session `cd`s.
   * A resolution hint for `sessionProjectDir` and the tree to diffstat — not
   * where the session's files are, which is the slug fixed at transcript
   * creation.
   */
  cwds: Map<string, string>;
}

async function readSessions(sessionsRoot: string): Promise<SessionFacts> {
  const facts: SessionFacts = { live: new Set(), busy: new Set(), names: new Map(), cwds: new Map() };
  let entries: string[];
  try {
    entries = await fs.readdir(sessionsRoot);
  } catch {
    return facts;
  }
  const docs: { sessionId: string; pid?: number; name?: string; cwd?: string; status?: string }[] = [];
  for (const entry of entries) {
    if (!entry.endsWith('.json')) continue;
    const doc = await readJsonSafe<{
      sessionId?: string;
      pid?: number;
      name?: string;
      cwd?: string;
      status?: string;
    }>(path.join(sessionsRoot, entry));
    if (typeof doc?.sessionId !== 'string') continue;
    docs.push({ sessionId: doc.sessionId, pid: doc.pid, name: doc.name, cwd: doc.cwd, status: doc.status });
  }

  // A pid that answers is not proof the session behind it is still there:
  // Claude Code recycles a finished background session's process into its spare
  // pool, where it survives for hours. Asked once for every pid, not per row.
  const spares = await recycledSpares(
    docs.map((d) => d.pid).filter((p): p is number => typeof p === 'number'),
  );

  for (const doc of docs) {
    if (typeof doc.pid === 'number' && isPidAlive(doc.pid) && !spares.has(doc.pid)) {
      facts.live.add(doc.sessionId);
    }
    if (doc.status !== 'idle') facts.busy.add(doc.sessionId);
    if (typeof doc.name === 'string' && doc.name !== '') facts.names.set(doc.sessionId, doc.name);
    if (typeof doc.cwd === 'string' && doc.cwd !== '') facts.cwds.set(doc.sessionId, doc.cwd);
  }
  return facts;
}

/**
 * The branch a team is on. `branch` reaches the header via the statusline hook,
 * which is push-only and only ever describes the CURRENT session — so for every
 * other team in the listing it has to come off disk. Reading .git/HEAD beats
 * spawning git per team: one small file, no subprocess, and a detached HEAD
 * simply yields nothing rather than a bogus name.
 */
/**
 * A session's own title and branch, read from its transcript: the last
 * `custom-title` is the latest /rename, the last `ai-title` Claude Code's own
 * title for it, the last `gitBranch` where the session was when it last wrote.
 * The live-process sidecar carries a name only while the process runs, so an
 * ended session was a bare `session-…` without this, and every row showed the
 * folder's CURRENT branch rather than its own.
 *
 * Searched from the end with a native byte search rather than parsed line by
 * line, and remembered with the byte offset reached: an ended transcript is read
 * once, a live one only for what it appended since. A quoted mention of these
 * records inside a message is stored escaped, so the markers only match real
 * records; a stray unescaped one on some other record is skipped by type.
 */
interface TranscriptFacts {
  customTitle?: string;
  aiTitle?: string;
  branch?: string;
  entrypoint?: string;
  mode?: DecidedMode;
  cwd?: string;
  lastCwd?: string;
}
const transcriptFacts = new Map<string, { offset: number; facts: TranscriptFacts }>();

function lastRecordField(buf: Buffer, type: string, key: string): string | undefined {
  const marker = `"type":"${type}"`;
  for (let at = buf.lastIndexOf(marker); at >= 0; at = at > 0 ? buf.lastIndexOf(marker, at - 1) : -1) {
    const start = buf.lastIndexOf(0x0a, at) + 1;
    const end = buf.indexOf(0x0a, at);
    try {
      const record = JSON.parse(buf.subarray(start, end < 0 ? buf.length : end).toString('utf8')) as Record<string, unknown>;
      const value = record[key];
      if (record.type === type && typeof value === 'string' && value !== '') return value;
    } catch {
      // Not a whole record; keep looking further back.
    }
  }
  return undefined;
}

function firstEntrypoint(buf: Buffer): string | undefined {
  const marker = '"entrypoint":"';
  const at = buf.indexOf(marker);
  if (at < 0) return undefined;
  const from = at + marker.length;
  const end = buf.indexOf(0x22, from);
  return end > from ? buf.subarray(from, end).toString('utf8') : undefined;
}

// `undefined` means this chunk had no `gitBranch` marker at all — the caller
// keeps whatever branch an earlier chunk already found. `null` means it did,
// and the tree was in a detached HEAD when it wrote — same as `branchOf`'s own
// read of .git/HEAD, not a name worth showing, but a real answer that must
// replace a stale branch from before the session went detached.
function lastBranch(buf: Buffer): string | null | undefined {
  const marker = '"gitBranch":"';
  const at = buf.lastIndexOf(marker);
  if (at < 0) return undefined;
  const from = at + marker.length;
  const end = buf.indexOf(0x22, from);
  const branch = end > from ? buf.subarray(from, end).toString('utf8') : undefined;
  return branch === 'HEAD' ? null : branch;
}

/**
 * The cwds this transcript records, walking backwards: `last` is the newest
 * record's — where the session last worked, which is the folder its row lists
 * under — and `filedUnder` the newest whose slug is the project dir's own name.
 *
 * Every record carries the LIVE cwd, which moves when the session `cd`s, while
 * the dir is named for where it started — so a record can name another folder
 * entirely (a worktree session opens with dozens naming the parent checkout).
 * Only a cwd that slugs back to `slug` can be the one this dir stands for.
 */
function lastCwds(buf: Buffer, slug: string): { last?: string; filedUnder?: string } {
  const marker = '"cwd":"';
  let last: string | undefined;
  for (let at = buf.lastIndexOf(marker); at >= 0; at = at > 0 ? buf.lastIndexOf(marker, at - 1) : -1) {
    const from = at + marker.length;
    const end = buf.indexOf(0x22, from);
    if (end <= from) continue;
    const cwd = buf.subarray(from, end).toString('utf8');
    last ??= cwd;
    if (cwd.replace(/[^a-zA-Z0-9]/g, '-') === slug) return { last, filedUnder: cwd };
  }
  return { last };
}

/**
 * The mode `team8:tasks` decided, read off the lead's own write of the run
 * log: the `mode: <x> — <reason>` line of `docs/team8/runs/<batch>.md`. Only a
 * tool_use record counts — the skill text arrives as a user record and quotes
 * the same line as an example — and the template's `mode: subagents | teammates …`
 * has no dash after the first word, so an unfilled log decides nothing.
 */
const DECIDED_MODE = /mode: (subagents|teammates|workflow) —/g;

function lastDecidedMode(buf: Buffer): DecidedMode | undefined {
  const marker = 'docs/team8/runs/';
  let at = buf.lastIndexOf(marker);
  while (at >= 0) {
    const start = buf.lastIndexOf(0x0a, at) + 1;
    const end = buf.indexOf(0x0a, at);
    const line = buf.subarray(start, end < 0 ? buf.length : end).toString('utf8');
    if (line.includes('"tool_use"')) {
      let found: DecidedMode | undefined;
      for (const m of line.matchAll(DECIDED_MODE)) found = m[1] as DecidedMode;
      if (found) return found;
    }
    at = start > 0 ? buf.lastIndexOf(marker, start - 1) : -1;
  }
  return undefined;
}

/** First read of a transcript: this much from the end, plus HEAD_WINDOW from the start. */
export const TAIL_WINDOW = 256 * 1024;
/** `entrypoint` sits on the first record, so the head is read once, separately. */
export const HEAD_WINDOW = 64 * 1024;

export async function transcriptMeta(
  file: string,
): Promise<{
  title?: string;
  branch?: string;
  entrypoint?: string;
  mode?: DecidedMode;
  cwd?: string;
  lastCwd?: string;
}> {
  let size: number;
  try {
    size = (await fs.stat(file)).size;
  } catch {
    return {};
  }
  const known = transcriptFacts.get(file);
  const first = !known || known.offset > size;
  // A first read of a big file starts TAIL_WINDOW from the end, at the next
  // record boundary; a title or branch written earlier and never rewritten is
  // not seen, and the row falls back to the sidecar name or the session id.
  let offset = first ? Math.max(0, size - TAIL_WINDOW) : known.offset;
  const facts: TranscriptFacts = first ? {} : { ...known.facts };
  if (size > offset) {
    const handle = await fs.open(file, 'r');
    try {
      if (first && offset > 0) {
        // Written on the first record, so only a read from the top can see it.
        const head = Buffer.alloc(Math.min(HEAD_WINDOW, size));
        await handle.read(head, 0, head.length, 0);
        facts.entrypoint = firstEntrypoint(head);
      }
      let read = Buffer.alloc(size - offset);
      await handle.read(read, 0, read.length, offset);
      if (first && offset > 0) {
        // Skip the partial record the window landed inside.
        const cut = read.indexOf(0x0a) + 1;
        offset += cut;
        read = read.subarray(cut);
      }
      // Whole lines only: a record being written right now is read next time.
      const whole = read.subarray(0, read.lastIndexOf(0x0a) + 1);
      facts.customTitle = lastRecordField(whole, 'custom-title', 'customTitle') ?? facts.customTitle;
      facts.aiTitle = lastRecordField(whole, 'ai-title', 'aiTitle') ?? facts.aiTitle;
      const foundBranch = lastBranch(whole);
      facts.branch = foundBranch === null ? undefined : (foundBranch ?? facts.branch);
      facts.mode = lastDecidedMode(whole) ?? facts.mode;
      // `file` is `<projectsRoot>/<slug>/<id>.jsonl` at every call site, so the
      // parent's name is the slug the cwd has to match.
      const cwds = lastCwds(whole, path.basename(path.dirname(file)));
      facts.cwd = cwds.filedUnder ?? facts.cwd;
      facts.lastCwd = cwds.last ?? facts.lastCwd;
      if (first && offset === 0) facts.entrypoint = firstEntrypoint(whole);
      transcriptFacts.set(file, { offset: offset + whole.length, facts });
    } finally {
      await handle.close();
    }
  }
  return {
    title: facts.customTitle ?? facts.aiTitle,
    branch: facts.branch,
    entrypoint: facts.entrypoint,
    mode: facts.mode,
    cwd: facts.cwd,
    lastCwd: facts.lastCwd,
  };
}

async function branchOf(cwd: string | undefined): Promise<string | undefined> {
  if (!cwd) return undefined;
  try {
    const head = await fs.readFile(path.join(cwd, '.git', 'HEAD'), 'utf8');
    const ref = /^ref:\s+refs\/heads\/(.+)$/m.exec(head.trim());
    return ref ? ref[1] : undefined;
  } catch {
    return undefined;
  }
}

/**
 * How much work is sitting uncommitted in a team's tree.
 *
 * `branchOf` above deliberately avoids a subprocess; this one cannot. A
 * diffstat means reading the index and diffing blobs, which is git's job and
 * nobody else's — so the listing pays for it once per DIRECTORY rather than
 * once per team, since several sessions open on one repo is ordinary.
 *
 * The timeout is not decoration: this runs on every follower tick, and a git
 * that never returns is a frame whose rows never refresh.
 */
const GIT_TIMEOUT_MS = 2000;

async function diffstatOf(cwd: string | undefined): Promise<TeamSummary['diffstat']> {
  if (!cwd) return undefined;
  try {
    const { stdout } = await execFileAsync('git', ['diff', '--shortstat', 'HEAD'], {
      cwd,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: 64 * 1024,
    });
    return parseShortstat(stdout);
  } catch {
    // Not a repo, no git on PATH, no HEAD to diff against yet, or a tree so
    // large the read timed out. None of those is a number to report.
    return undefined;
  }
}

/** ` 3 files changed, 14 insertions(+), 2 deletions(-)` — either clause can be absent. */
export function parseShortstat(out: string): TeamSummary['diffstat'] {
  const added = Number(/(\d+) insertions?\(\+\)/.exec(out)?.[1] ?? 0);
  const removed = Number(/(\d+) deletions?\(-\)/.exec(out)?.[1] ?? 0);
  return added === 0 && removed === 0 ? undefined : { added, removed };
}

/**
 * config.json is rewritten only when membership changes, so a team that has
 * done nothing all day but exchange mail would read as idle on its mtime alone.
 * The team's own event log is not usable here: it exists only for teams this
 * console has already watched, which is the opposite of the paging-back case.
 */
async function lastActivityOf(teamDir: string, configMtimeMs: number): Promise<number> {
  let latest = configMtimeMs;
  let entries: string[];
  try {
    entries = await fs.readdir(path.join(teamDir, 'inboxes'));
  } catch {
    return latest;
  }
  for (const entry of entries) {
    // `.json.lock` ends in `.lock`, so this also excludes the lockfile siblings.
    if (!entry.endsWith('.json')) continue;
    try {
      const st = await fs.stat(path.join(teamDir, 'inboxes', entry));
      if (st.mtimeMs > latest) latest = st.mtimeMs;
    } catch {
      // Vanished between readdir and stat.
    }
  }
  return latest;
}

/**
 * The newest workflow run in one session, for the picker's row.
 *
 * A run leaves two files, in two DIFFERENT subtrees of the same session:
 *
 *   <session>/subagents/workflows/<runId>/journal.jsonl   while it runs
 *   <session>/workflows/<runId>.json                      once it terminates
 *
 * so the snapshot's existence, not the journal's age, is what ends a run — a
 * run that finished a minute ago has a journal as fresh as a running one's.
 * The age is only here for the run killed mid-flight, whose snapshot never
 * lands and which would otherwise read as running for good.
 *
 * One stat per run directory, and for the winner alone one stat and one small
 * read — the snapshot is the only place the run's name exists.
 */
/**
 * How many Task-subagent transcripts sit under a session — the picker's second
 * member-count exception (decision 23). One readdir, no reads: the count is a
 * row's activity cell, not an ingest. `workflows` is a directory and the match
 * wants a `.jsonl` file, so a session that only ever ran workflows counts zero.
 */
async function subagentCountOf(sessionDir: string | null): Promise<number> {
  if (!sessionDir) return 0;
  try {
    const entries = await fs.readdir(path.join(sessionDir, 'subagents'));
    return entries.filter((e) => /^agent-.*\.jsonl$/.test(e)).length;
  } catch {
    return 0;
  }
}

async function workflowOf(
  sessionDir: string | null,
  now: number,
): Promise<TeamSummary['workflow']> {
  if (!sessionDir) return undefined;
  const runsDir = path.join(sessionDir, 'subagents', 'workflows');
  let entries: string[];
  try {
    entries = await fs.readdir(runsDir);
  } catch {
    return undefined;
  }
  let runId = '';
  let journalMtimeMs = 0;
  for (const entry of entries) {
    try {
      const st = await fs.stat(path.join(runsDir, entry, 'journal.jsonl'));
      if (st.mtimeMs > journalMtimeMs) {
        journalMtimeMs = st.mtimeMs;
        runId = entry;
      }
    } catch {
      // Not a run directory, or its journal is gone — either way, not a run.
    }
  }
  if (!runId) return undefined;

  const snapshot = path.join(sessionDir, 'workflows', `${runId}.json`);
  let ended = false;
  try {
    ended = (await fs.stat(snapshot)).isFile();
  } catch {
    // No snapshot: still running, or killed before it could write one.
  }
  const name = ended ? await workflowNameOf(snapshot) : undefined;
  return {
    runId,
    ...(name ? { name } : {}),
    live: !ended && now - journalMtimeMs < IDLE_GRACE_MS,
  };
}

/**
 * Deliberately not `readJsonSafe`: its retry exists for files rewritten under
 * us, and a snapshot is written once. A torn or nameless one simply has no name
 * to give, which the row already renders as the run id.
 */
async function workflowNameOf(snapshot: string): Promise<string | undefined> {
  try {
    const raw = JSON.parse(await fs.readFile(snapshot, 'utf8')) as { workflowName?: unknown };
    return typeof raw.workflowName === 'string' && raw.workflowName ? raw.workflowName : undefined;
  } catch {
    return undefined;
  }
}

/** The first entry of `dir` the caller recognises, joined — never a built path. */
async function entryIn(dir: string, match: (entry: string) => boolean): Promise<string | null> {
  try {
    const entry = (await fs.readdir(dir)).find(match);
    return entry === undefined ? null : path.join(dir, entry);
  } catch {
    return null;
  }
}

/**
 * One run's script, for `GET /api/workflow/:runId/script`. The frame never
 * carries it — `leanRun` strips it, at 65% of the model's bytes — so this is
 * where a view that wants the source gets it.
 *
 * Two copies exist, and they are not the same file:
 *
 *   <session>/workflows/scripts/<name>-<runId>.js   as executed, from run START
 *   <session>/workflows/<runId>.json  → `script`    inline, once it terminated
 *
 * The first wins, and is why a LIVE run can show its source at all. Neither is
 * `snapshot.scriptPath`, which points at the original in the repo and may have
 * been edited since.
 *
 * `runId` comes from the browser and is about to name a file, so it is gated
 * twice and interpolated into a path neither time: it must name a run already
 * ingested off disk, and it is then matched against real directory entries.
 */
export async function workflowScriptOf(
  sessionDir: string,
  runId: string,
  knownRuns: ReadonlySet<string>,
): Promise<{ source: 'as-executed' | 'snapshot'; path: string; script: string } | null> {
  if (!knownRuns.has(runId)) return null;

  const workflows = path.join(sessionDir, 'workflows');
  const asExecuted = await entryIn(path.join(workflows, 'scripts'), (e) => e.endsWith(`-${runId}.js`));
  if (asExecuted) {
    try {
      return { source: 'as-executed', path: asExecuted, script: await fs.readFile(asExecuted, 'utf8') };
    } catch {
      // Deleted under us; the snapshot below may still hold a copy.
    }
  }

  const snapshot = await entryIn(workflows, (e) => e === `${runId}.json`);
  if (!snapshot) return null;
  const raw = await readJsonSafe<{ script?: unknown }>(snapshot);
  const script = typeof raw?.script === 'string' && raw.script ? raw.script : null;
  return script === null ? null : { source: 'snapshot', path: snapshot, script };
}

/**
 * Every team on the machine, dead ones included — paging back through a team
 * that has ended is the point of the selector, and `departed` already renders
 * one. Metadata only: folding each team's log to report cost or tokens measured
 * 48x this whole listing PER TEAM, on the same thread as the SSE flush.
 *
 * A team is omitted only when it could not be selected: no config.json, one
 * that survives readJsonSafe's retry still unparseable, or one whose name and
 * members are not the right shape. The listing is the definition of selectable,
 * so an entry that renders but cannot be picked would be a trap.
 */
/**
 * Which teams a live session is actually driving.
 *
 * `config.leadSessionId` cannot answer this: once a team is re-keyed it holds a
 * fresh id belonging to no session, so joining live sessions on it marked every
 * real team `done` while its lead sat there working. The teammates' sidecars
 * can — they live under the lead session's OWN directory and name their team —
 * and looking only under sessions already known to be live keeps this to a
 * handful of reads rather than a walk of every project.
 */
async function teamsOfLiveSessions(
  projectsRoot: string,
  sessions: SessionFacts,
): Promise<Map<string, string>> {
  const teams = new Map<string, string>();
  for (const sessionId of sessions.live) {
    const sessionDir = await sessionProjectDir(projectsRoot, sessionId, sessions.cwds.get(sessionId));
    if (!sessionDir) continue;
    const dir = path.join(sessionDir, 'subagents');
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.endsWith('.meta.json')) continue;
      const meta = await readJsonSafe<{ teamName?: string; taskKind?: string }>(
        path.join(dir, entry),
      );
      if (meta?.taskKind !== 'in_process_teammate') continue;
      if (typeof meta.teamName === 'string' && meta.teamName !== '') {
        teams.set(meta.teamName, sessionId);
      }
    }
  }
  return teams;
}

/**
 * Where a session's records live — the only thing that makes a config-less
 * session selectable, since it has no config.json to check the way a team does.
 *
 * The slug comes off the session's recorded cwd when there is a record; the
 * scan is the fallback for a session whose `sessions/<id>.json` was never
 * written or has since been reaped, which is exactly the long-lived,
 * team-less session this path exists for.
 *
 * **The transcript counts, not just the directory.** Claude Code writes
 * `<slug>/<sessionId>.jsonl` for every session, but only creates the sibling
 * `<slug>/<sessionId>/` directory once that session spills a tool result or
 * spawns a subagent. A bare solo window has the file and no directory — so
 * requiring the directory 404'd `/api/select-session` for precisely the
 * sessions the route was widened to serve. Returns the DIRECTORY either way,
 * since that is what the caller ingests; it just no longer has to exist yet.
 */
export async function sessionProjectDir(
  projectsRoot: string,
  sessionId: string,
  cwd?: string,
): Promise<string | null> {
  const isDir = async (dir: string): Promise<boolean> => {
    try {
      return (await fs.stat(dir)).isDirectory();
    } catch {
      return false;
    }
  };
  const isFile = async (file: string): Promise<boolean> => {
    try {
      return (await fs.stat(file)).isFile();
    } catch {
      return false;
    }
  };
  const found = async (slug: string): Promise<string | null> => {
    const dir = path.join(projectsRoot, slug, sessionId);
    if (await isDir(dir)) return dir;
    return (await isFile(`${dir}.jsonl`)) ? dir : null;
  };
  if (cwd) {
    const hit = await found(cwd.replace(/[^a-zA-Z0-9]/g, '-'));
    if (hit) return hit;
  }
  let slugs: string[];
  try {
    slugs = await fs.readdir(projectsRoot);
  } catch {
    return null;
  }
  for (const slug of slugs) {
    const hit = await found(slug);
    if (hit) return hit;
  }
  return null;
}

/** The `forkedFrom` header Claude Code writes as a `/branch`'d transcript's first record. */
async function forkParentOf(transcript: string): Promise<string | undefined> {
  let head: string;
  try {
    const fh = await fs.open(transcript, 'r');
    try {
      const buf = Buffer.alloc(65536);
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
      head = buf.subarray(0, bytesRead).toString('utf8');
    } finally {
      await fh.close();
    }
  } catch {
    return undefined;
  }
  try {
    const first = JSON.parse(head.split('\n', 1)[0]) as { forkedFrom?: { sessionId?: unknown } };
    const parent = first.forkedFrom?.sessionId;
    return typeof parent === 'string' && parent !== '' ? parent : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The session, then each `/branch` ancestor. `/branch` gives the fork a new id
 * but never touches config.json, so a forked lead's team is keyed on an
 * ancestor. Capped at 20 hops, like the launcher's walk.
 */
export async function forkChainOf(projectsRoot: string | undefined, sessionId: string): Promise<string[]> {
  const chain = [sessionId];
  if (!projectsRoot) return chain;
  while (chain.length <= 20) {
    const dir = await sessionProjectDir(projectsRoot, chain[chain.length - 1]);
    const parent = dir ? await forkParentOf(`${dir}.jsonl`) : undefined;
    if (!parent || chain.includes(parent)) break;
    chain.push(parent);
  }
  return chain;
}

/** A team's row, named by the session actually driving it. */
export function toSessionRow(
  team: TeamSummary,
  driver: string,
  facts: { busy: boolean; folder: string; diffstat?: SessionRow['diffstat'] },
): SessionRow {
  return {
    id: driver || team.leadSessionId,
    team: team.name,
    title: team.goal ?? team.name,
    members: team.members,
    folder: facts.folder,
    busy: facts.busy,
    current: team.current,
    ...(team.branch ? { branch: team.branch } : {}),
    ...(team.mode ? { mode: team.mode } : {}),
    ...(team.workflow ? { workflow: team.workflow } : {}),
    ...(team.subagents ? { subagents: team.subagents } : {}),
    ...(facts.diffstat ? { diffstat: facts.diffstat } : {}),
  };
}

/**
 * The picker's rows: one per session whose process is running, right now.
 * Computed by the follower every tick and carried on the frame, so the cost
 * here is paid continuously — which is why it is O(live sessions) and nothing
 * on disk is enumerated. A past session is reached by resuming it from the
 * terminal, which makes it live and therefore listed.
 */
export async function listLive(
  teamsRoot: string,
  sessionsRoot: string,
  projectsRoot: string,
  current: string,
): Promise<{ rows: SessionRow[]; walk: TeamWalk }> {
  const walk = await walkTeams(teamsRoot, sessionsRoot, current, projectsRoot);
  const { sessions, now, leadSessions, adopted } = walk;
  // One git invocation per DIRECTORY, not per row: two sessions open on the
  // same repo report the same tree.
  const diffstats = new Map<string, SessionRow['diffstat']>();
  const diffstatOfCached = async (folder: string) => {
    if (!diffstats.has(folder)) diffstats.set(folder, await diffstatOf(folder));
    return diffstats.get(folder);
  };
  const rows: SessionRow[] = [];

  for (const team of walk.teams) {
    // Cheap records are for discovery, not for the picker.
    if (!team.leadAlive) continue;
    const driver = leadSessions.get(team.name) ?? team.leadSessionId;
    const folder = team.folder ?? sessions.cwds.get(driver) ?? walk.needsDiffstat.get(team.name) ?? '';
    rows.push(
      toSessionRow(team, driver, {
        busy: sessions.busy.has(driver),
        folder,
        diffstat: folder ? await diffstatOfCached(folder) : undefined,
      }),
    );
  }

  // A session represented by a team row must not also appear as a bare one.
  const covered = new Set([
    ...walk.teams.map((t) => t.leadSessionId),
    ...walk.teams.flatMap((t) => leadSessions.get(t.name) ?? []),
    ...adopted,
  ]);
  for (const sessionId of sessions.live) {
    if (covered.has(sessionId)) continue;
    const cwd = sessions.cwds.get(sessionId);
    const dir = await sessionProjectDir(projectsRoot, sessionId, cwd);
    if (!dir) continue;
    const transcript = await transcriptMeta(`${dir}.jsonl`);
    // `claude -p` and SDK runs (the console's own briefs, headless reviewers)
    // are not sessions anyone switches to; /resume leaves them out too.
    if (transcript.entrypoint === 'sdk-cli') continue;
    // Where the session last worked — never only the sidecar's started-in
    // cwd, which filed moved sessions under the wrong folder for good.
    const folder = transcript.lastCwd ?? cwd;
    if (!folder) continue;
    const workflow = await workflowOf(dir, now);
    const subagents = await subagentCountOf(dir);
    const diffstat = await diffstatOfCached(folder);
    const branch = transcript.branch ?? (await branchOf(folder));
    rows.push({
      id: sessionId,
      title: sessions.names.get(sessionId) ?? transcript.title ?? `session-${sessionId.slice(0, 8)}`,
      members: 1,
      folder,
      busy: sessions.busy.has(sessionId),
      current: sessionId === current,
      ...(branch ? { branch } : {}),
      ...(transcript.mode ? { mode: transcript.mode } : {}),
      ...(workflow ? { workflow } : {}),
      ...(subagents > 0 ? { subagents } : {}),
      ...(diffstat ? { diffstat } : {}),
    });
  }
  return { rows, walk };
}

/** One read of `teams/` and the sidecars, shared by the listing and the follower's targeting. */
interface TeamWalk {
  sessions: SessionFacts;
  now: number;
  teams: TeamSummary[];
  leadSessions: Map<string, string>;
  /** `leadSessions` before adoptByCwd: only a sidecar or config.leadSessionId. */
  drivers: Map<string, string>;
  needsDiffstat: Map<string, string>;
  adopted: Set<string>;
}

/** The picker's rows for the Codex sessions the registry holds as live. */
export async function codexRows(
  sessions: CodexSession[],
  home: string,
  current: string,
  subagentsOf: (s: CodexSession) => Promise<number>,
): Promise<SessionRow[]> {
  const rows: SessionRow[] = [];
  for (const s of sessions) {
    if (!s.cwd) continue;
    const subagents = await subagentsOf(s);
    const branch = await branchOf(s.cwd);
    const diffstat = await diffstatOf(s.cwd);
    rows.push({
      id: s.id,
      cli: 'codex',
      title: (await threadNameOf(home, s.id)) ?? path.basename(s.cwd),
      members: 1,
      folder: s.cwd,
      busy: s.busy,
      current: s.id === current,
      ...(branch ? { branch } : {}),
      ...(subagents > 0 ? { subagents } : {}),
      ...(diffstat ? { diffstat } : {}),
    });
  }
  return rows;
}

/** With no Claude session to show, the console shows the newest Codex one. */
export function autoCodexTarget(opts: { claudeLive: number; codex: CodexSession[]; current: string }): string | undefined {
  if (opts.claudeLive > 0 || opts.codex.length === 0) return undefined;
  if (opts.codex.some((s) => s.id === opts.current)) return undefined;
  return opts.codex[opts.codex.length - 1].id;
}

export async function walkTeams(
  teamsRoot: string,
  sessionsRoot: string,
  current: string,
  projectsRoot?: string,
): Promise<TeamWalk> {
  let entries: string[] = [];
  try {
    entries = await fs.readdir(teamsRoot);
  } catch {
    // No teams directory at all is the config-less machine, not an empty
    // picker: the session rows below are the only thing it has to offer.
  }

  const sessions = await readSessions(sessionsRoot);
  // team -> the REAL session driving it, which is also the only place its name
  // ("team8", whatever `/rename` last wrote) can be read from.
  const liveTeams = projectsRoot
    ? await teamsOfLiveSessions(projectsRoot, sessions)
    : new Map<string, string>();
  // The folders live sessions started in: the one piece of folder evidence
  // adoptByCwd accepts, and the only reason to read further into a team whose
  // config names a dead lead.
  const liveCwds = new Set(
    [...sessions.live].map((id) => sessions.cwds.get(id)).filter((c): c is string => Boolean(c)),
  );
  const now = Date.now();
  const teams: TeamSummary[] = [];
  // Team directory -> the cwd its lead sits in, kept for the cwd pass below.
  const leadCwds = new Map<string, string>();
  // Team directory -> the session actually driving it (leadSession below),
  // for the folder scope: config.leadSessionId is stale once a team is
  // re-keyed and would attribute the team to the folder it merely started in.
  const leadSessions = new Map<string, string>();
  // Team directory -> the tree to diffstat, read only once the listing's scope
  // has dropped the teams that belong to other folders.
  const needsDiffstat = new Map<string, string>();
  for (const name of entries) {
    const teamDir = path.join(teamsRoot, name);
    let configMtimeMs: number;
    try {
      const st = await fs.stat(path.join(teamDir, 'config.json'));
      if (!st.isFile()) continue;
      configMtimeMs = st.mtimeMs;
    } catch {
      continue;
    }
    const config = await readJsonSafe<TeamConfig>(path.join(teamDir, 'config.json'));
    if (!config || typeof config.name !== 'string' || !Array.isArray(config.members)) continue;

    // A team whose lead session id is missing is still selectable: its log
    // history is exactly what paging back means.
    const leadSessionId = typeof config.leadSessionId === 'string' ? config.leadSessionId : '';
    // Either answer proves the lead is there: the sidecars say a live session
    // is driving this team, or config.json's leadSessionId is a real session
    // that is still running (a team that has never been re-keyed).
    const leadSession = liveTeams.get(name) ?? leadSessionId;
    const leadAlive = liveTeams.has(name) || (leadSessionId !== '' && sessions.live.has(leadSessionId));
    const lead = config.members.find((m) => m.agentId === config.leadAgentId) ?? config.members[0];
    const leadCwd = lead?.cwd ?? '';
    // Decided on config.json alone. A team with no live lead and no live
    // session in its folder is recorded from its config and nothing else —
    // enough for `teamOfSession` to still match a `/branch` ancestor's team,
    // and for `autoTeam` and the picker to skip it — before its inboxes, its
    // lead's transcript or its tree are read. That was most of the walk's
    // time on a machine with a hundred finished teams.
    if (!leadAlive && !liveCwds.has(leadCwd)) {
      leadSessions.set(name, leadSession);
      teams.push({
        name,
        members: config.members.length,
        createdAt: typeof config.createdAt === 'number' ? config.createdAt : 0,
        leadSessionId,
        leadAlive: false,
        lastActivityAt: configMtimeMs,
        // For boot discovery only, never a row: recency off the stat already
        // taken lets `autoTeam` pick a just-written team before its lead's
        // sidecar exists. `listLive` filters on `leadAlive`, which stays false.
        live: now - configMtimeMs < IDLE_GRACE_MS,
        current: false,
        state: 'done',
      });
      continue;
    }

    const lastActivityAt = await lastActivityOf(teamDir, configMtimeMs);
    leadCwds.set(name, leadCwd);
    leadSessions.set(name, leadSession);
    // Where the lead's files actually are: the sidecar cwd is the started-in
    // directory and a re-keyed team's members[] can name another one, so both
    // are only hints. `leadSession` must be non-empty — `sessionProjectDir`
    // with `''` resolves to the slug dir itself.
    const leadDir =
      projectsRoot && leadSession
        ? await sessionProjectDir(projectsRoot, leadSession, sessions.cwds.get(leadSession) ?? lead?.cwd)
        : null;
    const workflow = await workflowOf(leadDir, now);
    const subagents = await subagentCountOf(leadDir);
    // A folder candidate adoption passes over below keeps `done`; adoptByCwd
    // rewrites the one it takes.
    const state: TeamSummary['state'] = !leadAlive ? 'done' : sessions.busy.has(leadSession) ? 'live' : 'idle';
    needsDiffstat.set(name, leadCwd);
    const leadTranscript = leadDir ? await transcriptMeta(`${leadDir}.jsonl`) : {};
    teams.push({
      // The DIRECTORY name, not config.name: the ingest gates its own team's
      // config.json on the directory, so a mismatch would make the team
      // unselectable in practice.
      name,
      members: config.members.length,
      createdAt: typeof config.createdAt === 'number' ? config.createdAt : 0,
      leadSessionId,
      leadAlive,
      lastActivityAt,
      live: leadAlive || now - lastActivityAt < IDLE_GRACE_MS,
      current: false,
      branch: leadTranscript.branch ?? (await branchOf(lead?.cwd)),
      // Named after the session actually driving the team. Keyed on
      // config.leadSessionId this was blank for every re-keyed team — the live
      // one showed no name while a four-hour-dead one showed its own.
      goal: sessions.names.get(leadSession) ?? leadTranscript.title,
      state,
      // Where the lead last worked — never members[].cwd, which a re-keyed
      // team leaves naming the folder its stale lead joined from.
      ...(leadTranscript.lastCwd ? { folder: leadTranscript.lastCwd } : {}),
      ...(leadTranscript.mode ? { mode: leadTranscript.mode } : {}),
      ...(workflow ? { workflow } : {}),
      ...(subagents > 0 ? { subagents } : {}),
    });
  }

  // Runs first: a session it hands a team to is represented by that team's row
  // and must not also appear in a listing as a bare session.
  const drivers = new Map(leadSessions);
  const adopted = adoptByCwd(teams, leadCwds, leadSessions, sessions, now);
  // After adoption, against every identity the session on screen can carry:
  // `/s/<uuid>` hands over a session id, and the only row for a session that
  // drives a team is the team's, named by its directory. The `''` guard is
  // load-bearing — at boot with neither `--team` nor `--session` it would
  // otherwise match every team whose leadSessionId was coerced to `''` above.
  for (const t of teams) {
    t.current =
      current !== '' &&
      (t.name === current || t.leadSessionId === current || drivers.get(t.name) === current);
  }
  return { sessions, now, teams, leadSessions, drivers, needsDiffstat, adopted };
}

/**
 * Links a team to the live session driving it by the directory they share.
 *
 * The sidecar route can only answer once a TEAMMATE has spawned, because a
 * sidecar is a teammate's own file. A session that has just started — the lead
 * alone, no teammates yet — therefore had no name and no proof of life: the
 * picker offered `session-e9044edd · 1 agent · idle` for a session that was
 * running at that moment, and the row said nothing a person could recognise.
 *
 * Evidence, not derivation: members[] records each member's cwd, and the
 * session records its own. Two guards keep it honest — a cwd running more than
 * one live session is ambiguous and is skipped rather than guessed at, and only
 * the most recently active team in a directory is claimed, so yesterday's
 * leftover team in the same repo is not resurrected as live.
 */
function adoptByCwd(
  teams: TeamSummary[],
  leadCwds: Map<string, string>,
  leadSessions: Map<string, string>,
  sessions: SessionFacts,
  now: number,
): Set<string> {
  const adopted = new Set<string>();
  const byCwd = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const sessionId of sessions.live) {
    const cwd = sessions.cwds.get(sessionId);
    if (!cwd) continue;
    if (byCwd.has(cwd)) ambiguous.add(cwd);
    else byCwd.set(cwd, sessionId);
  }
  for (const cwd of ambiguous) byCwd.delete(cwd);
  if (byCwd.size === 0) return adopted;

  const claimed = new Set(teams.filter((t) => t.leadAlive).map((t) => t.name));
  // A session already driving a team is represented by that team's row. A
  // resume leaves a fresh lead-only directory in its folder, and adopting it
  // too listed the same session twice.
  const driving = new Set([...claimed].map((name) => leadSessions.get(name)));
  for (const [cwd, sessionId] of byCwd) {
    if (driving.has(sessionId)) continue;
    const best = teams
      .filter(
        (t) =>
          !claimed.has(t.name) &&
          leadCwds.get(t.name) === cwd &&
          // Bounded, and this bound is the whole point. Sharing a working
          // directory is weak evidence — two sessions open on the same repo is
          // ordinary — so without it a live session with no team of its own
          // adopts the most recent LEFTOVER team in that directory and reports
          // it as live. Observed: a session adopting a team last touched 26
          // hours earlier, which then showed as `1 agent live` in the picker.
          // A session genuinely driving a re-keyed team is writing to it, so
          // requiring recent movement keeps the `/branch` case and drops the
          // corpses.
          now - t.lastActivityAt < IDLE_GRACE_MS,
      )
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt)[0];
    if (!best) continue;
    claimed.add(best.name);
    adopted.add(sessionId);
    leadSessions.set(best.name, sessionId);
    best.leadAlive = true;
    best.live = true;
    best.state = 'live';
    // The running session's own name wins over a title read from the stale
    // lead's transcript.
    best.goal = sessions.names.get(sessionId) ?? best.goal;
  }
  return adopted;
}

/**
 * A store wrapper that only writes while its generation is the current one.
 *
 * `FileIngest.close()` stops the timers and the watchers, but it does not stop
 * work already in flight: `sweep()` tests its `closed` flag between files, so
 * the file it is awaiting completes, and a debounced watcher callback that has
 * already fired never tests it at all. A retired ingest therefore keeps writing
 * — measured, one roster row landing in the NEXT team's log — and its `onTeam`
 * can call `setTeam` and yank the console back to the team the operator just
 * left, with nothing on screen to explain it. Since the generation is bumped
 * BEFORE close(), everything already scheduled is inert from that instant.
 */
export function fencedSink(live: Store, generation: number, current: () => number): Store {
  const mine = () => generation === current();
  return {
    // No caller reads this event back; the return only satisfies the contract.
    append: (kind: EventKind, payload: unknown, agent?: string): StoredEvent =>
      mine() ? live.append(kind, payload, agent) : { seq: 0, ts: Date.now(), kind, agent, payload },
    replay: () => live.replay(),
    setTeam: (name: string) => {
      if (mine()) live.setTeam(name);
    },
    close: () => {},
  };
}

export async function main(argv: string[]): Promise<number> {
  const cli = parseArgs(argv);

  if (cli.command === 'measure') {
    if (!cli.session) {
      console.error('usage: measure <session-id> [--since <ISO time>] [--json]');
      return 1;
    }
    return runMeasure({ claudeHome: cli.claudeHome, sessionId: cli.session, json: cli.json, since: cli.since }, (text) => console.log(text));
  }

  if (cli.command === 'setup' || cli.command === 'uninstall') {
    const guard = checkClaudeVersion(await readClaudeVersion());
    if (!guard.ok) console.warn(`warning: ${guard.message}`);
    console.log(
      await runSetup({
        settingsPath: cli.settingsPath,
        port: cli.port,
        confirm: cli.confirm,
        uninstall: cli.command === 'uninstall',
      }),
    );
    const hasCodex = await execFileAsync('codex', ['--version']).then(() => true, () => false);
    const codexOut = await runCodexSetup({
      hooksPath: path.join(codexHome(), 'hooks.json'),
      linkPath: path.join(cli.claudeHome, 'team8', 'plugin'),
      pluginDir: PLUGIN_DIR,
      port: cli.port,
      confirm: cli.confirm,
      uninstall: cli.command === 'uninstall',
      hasCodex,
    });
    if (codexOut) console.log(codexOut);
    return 0;
  }

  // A detached server whose output goes to a log nobody reads must not die
  // silently: log and keep serving rather than taking Node's default exit.
  process.on('unhandledRejection', (err) => logError('unhandled rejection', err));
  process.on('uncaughtException', (err) => logError('uncaught exception', err));

  const guard = checkClaudeVersion(await readClaudeVersion());
  console.log(guard.ok ? guard.message : `warning: ${guard.message}`);

  // Claimed before the store and the boot sweep, which take seconds on a busy
  // ~/.claude. A closed port for that long sends every hook's POST on to
  // console-restart.sh, and each restart it spawned raced this one for the port,
  // writing into the team log before it lost.
  const server = createBootingServer();
  let port: number;
  try {
    port = await listen(server, cli.port);
  } catch (err) {
    logError(`port ${cli.port} unavailable, exiting`, err);
    process.exit(1);
  }

  const teamsRoot = path.join(cli.claudeHome, 'teams');
  const sessionsRoot = path.join(cli.claudeHome, 'sessions');
  const projectsRoot = path.join(cli.claudeHome, 'projects');
  setTeamsRoot(teamsRoot);
  const codexDir = codexHome();
  const codexRoot = path.join(codexDir, 'sessions');
  const codexSessions = createCodexSessions({
    file: path.join(cli.claudeHome, 'team8', 'codex-sessions.json'),
    sessionsRoot: codexRoot,
  });
  // file -> whether its first line names `id` as parent; a rollout's first line never changes.
  const codexParents = new Map<string, string | null>();
  const codexSubagentsOf = async (s: CodexSession): Promise<number> => {
    let n = 0;
    for (const dir of codexDayDirs(codexRoot, s.rollout, new Date())) {
      let names: string[];
      try {
        names = await fs.readdir(dir);
      } catch {
        continue;
      }
      for (const name of names) {
        const file = path.join(dir, name);
        if (!name.endsWith('.jsonl') || file === s.rollout) continue;
        if (!codexParents.has(file)) {
          const fh = await fs.open(file, 'r').catch(() => null);
          if (!fh) continue;
          try {
            const { buffer, bytesRead } = await fh.read(Buffer.alloc(65536), 0, 65536, 0);
            const meta = metaOf(buffer.subarray(0, bytesRead).toString('utf8').split('\n')[0]);
            // A first line still being written is asked again on the next tick.
            if (meta) codexParents.set(file, meta.parent ?? null);
          } finally {
            await fh.close();
          }
        }
        if (codexParents.get(file) === s.id) n += 1;
      }
    }
    return n;
  };

  const discovered = await discoverTeam(teamsRoot, sessionsRoot, cli.team, { session: cli.session, projectsRoot });
  // --team can name a team whose config.json has not been written yet (the
  // launcher announces before the spawn that creates it); discoverTeam then
  // reports unknown rather than guessing, so fall back to the name itself —
  // the ingest below picks up the directory once it appears.
  const teamName = discovered?.teamName ?? cli.team;
  let leadSessionId = discovered?.leadSessionId ?? cli.session;

  const store = openStore(cli.dbPath, teamName ?? '');
  const permits = createPermits();
  const outbox = createOutbox();

  /**
   * The published frame. `project()` folds a TEAM and knows nothing about
   * workflows, so mode and runs are layered on here rather than threaded
   * through it — one replay, one place where the two modes meet.
   */
  const briefs = createBriefs({ publish: () => hub.publish() });
  const plans = createPlanReader();

  // A switch is reading its target in, and the select routes answer 409 until
  // it lands. Declared ahead of `publish`, which the boot sweep already calls.
  let switching = false;
  let build = await readBuildInfo(fileURLToPath(import.meta.url), cli.claudeHome);
  // What the operator asked to see. currentTeam/currentSession below record what
  // is SHOWN; the follower moves that toward this. --session wins over --team: an
  // older launcher passed both, and its team came from that same session.
  let watching: Watching = cli.session
    ? { kind: 'session', id: cli.session }
    : cli.team
      ? { kind: 'team', name: cli.team }
      : { kind: 'auto' };
  const record = recordPathFor(cli.dbPath, port);
  // Chained so two quick watch changes cannot rename out of order and leave the older one on disk.
  let recording = Promise.resolve();
  const watch = (next: Watching): void => {
    watching = next;
    const entry = { pid: process.pid, port, version: build.version, watching };
    // What console-restart.sh and console-hint.sh reopen after a crash or an upgrade.
    recording = recording
      .then(() => writeConsoleRecord(record, entry))
      .catch((err: unknown) => logError('console record', err));
  };
  watch(watching);

  const publish = (): TeamState => {
    const events = store.replay();
    const team = project(events, cli.readOnly);
    const workflows = foldWorkflows(events);
    const lead = (team.agents.find((a) => a.isLead) ?? team.agents[0])?.name;
    // The re-run rule lives here because this is the only place the folded task
    // list exists. It is a signature comparison per frame and a no-op until
    // somebody has asked for a brief at all.
    briefs.observe({ agents: team.agents, tasks: team.tasks }, hub.clients > 0);
    // Holds taken for sessions the console was not showing ride on the permits,
    // not the log (see hooks.ts): the ones for the session on screen join its
    // cards, and every one marks its picker row.
    const foreign = permits.list().filter((p) => p.session !== undefined);
    return {
      ...team,
      needsYou: [...team.needsYou, ...foreign.flatMap((p) => (p.session === leadSessionId && p.card ? [p.card] : []))],
      // Hook-supplied values win; the disk-derived ones are the floor, so the
      // header is right whether or not the status line is installed.
      sessionName: team.sessionName ?? leadFacts.sessionName,
      branch: team.branch ?? leadFacts.branch,
      // A session with no team config projects '' here; the picker needs the id
      // to name and mark the session on screen.
      leadSessionId: team.leadSessionId || (leadSessionId ?? ''),
      mode: modeOf(team.agents.length, workflows),
      decidedMode: leadFacts.mode,
      ...(liveRows
        ? { sessions: liveRows.map((r) => (foreign.some((p) => p.session === r.id) ? { ...r, needsYou: true as const } : r)) }
        : {}),
      switching,
      leadReachable: leadSessionId !== undefined && outbox.reachable(leadSessionId),
      ...(codexOnScreen ? { cli: 'codex' as const } : {}),
      watching,
      build,
      workflows,
      brief: briefs.current(),
      // Keyed on the server's own lead session, not team.leadSessionId: a
      // session with no team config projects that as '' for every session.
      plan: lead ? plans.read(events, lead) : undefined,
    };
  };

  const hub = createStream(publish);

  // Every append is a state change, so the store is the single publish point;
  // the fold runs per coalesced flush rather than being cached, which at a few
  // events a second is cheaper than keeping a second copy of the truth.
  const live: Store = {
    append(kind: EventKind, payload: unknown, agent?: string): StoredEvent {
      const ev = store.append(kind, payload, agent);
      hub.publish();
      return ev;
    },
    replay: () => store.replay(),
    setTeam: (name: string) => store.setTeam(name),
    close: () => store.close(),
  };

  // The ingest's licence to write — see fencedSink.
  let generation = 0;
  // The authoritative answer to "which team is showing". NOT state().teamName,
  // which is '' for the whole window between setTeam and the sweep landing.
  let currentTeam = teamName ?? '';
  // The session the console is scoped to when there is no team at all — set at
  // boot by `--session`, and by selectSession below. Kept apart from
  // `currentTeam` so neither mode's no-op check can answer for the other.
  let currentSession = teamName ? '' : (leadSessionId ?? '');
  // The session on screen when it is a Codex one, recorded when it is put on
  // screen: the registry drops a session at its SessionEnd, and the transcript
  // still on screen stays a Codex one. `cwd` is refreshed by the follower.
  const codexOf = (id: string): { id: string; cwd: string } | undefined => {
    const s = codexSessions.get(id);
    return s ? { id: s.id, cwd: s.cwd } : undefined;
  };
  let codexOnScreen = currentSession ? codexOf(currentSession) : undefined;
  // The picker's rows, as of the follower's last tick, and their JSON so a
  // tick that changed nothing publishes nothing. Not `sessions`: several
  // closures below bind that name to `readSessions()`.
  let liveRows: SessionRow[] | undefined;
  let liveRowsJson = '';
  // Tail states and usage ledger per target, handed from the ingest that
  // served a target to the next one opened for it: the store keeps the
  // events, this keeps the offsets and what they were already billed, and a
  // switch back then pumps only what was appended since.
  const carryByTarget = new Map<string, ReturnType<FileIngest['close']>>();

  const ingestPaths = {
    projects: projectsRoot,
    teams: teamsRoot,
    tasks: path.join(cli.claudeHome, 'tasks'),
    sessions: sessionsRoot,
    statusLines: path.join(cli.claudeHome, 'session-deck', 'status'),
  };
  const startIngest = (
    gen: number,
    team: string | undefined,
    lead: string | undefined,
    carry?: ReturnType<FileIngest['close']>,
  ) =>
    startFileIngest(fencedSink(live, gen, () => generation), {
      paths: ingestPaths,
      teamName: team,
      leadSessionId: lead,
      sessionOnly: team === undefined && lead !== undefined,
      adoptExistingTeams: false,
      ...(() => {
        const cx = team === undefined && lead ? codexSessions.get(lead) : undefined;
        return cx ? { codex: { sessionsRoot: codexRoot, sessionId: cx.id, rollout: cx.rollout } } : {};
      })(),
      ...carry,
      onTeam: (info) => {
        if (gen !== generation) return;
        store.setTeam(info.teamName);
        currentTeam = info.teamName;
        leadSessionId = info.leadSessionId;
      },
      onLeadSession: (id) => {
        if (gen === generation) leadSessionId = id;
      },
    });

  // `let`, so the closures below — and `stop`'s close, and the hook's drain —
  // follow the rebind instead of staying frozen on the boot ingest.
  // `leadSessionId`, not `discovered?.leadSessionId`: with no team to discover
  // the only session id we have is the one `--session` named, and the ingest
  // scopes workflow runs on it.
  let ingest = startIngest(generation, teamName, leadSessionId);
  await ingest.sweep();

  /**
   * Session name and branch read off disk for the CURRENT team, refreshed by
   * the follower. A floor under the `statusline` hook, which is optional.
   */
  let leadFacts: { sessionName?: string; branch?: string; mode?: DecidedMode } = {};

  /**
   * The same facts a picker row carries, read off the session's own transcript
   * and sidecar — for a target `followRealTeam`'s listing has no row for,
   * because its process is not running.
   */
  const leadFactsOf = async (id: string | undefined): Promise<typeof leadFacts> => {
    if (!id) return {};
    const cx = codexOnScreen?.id === id ? codexOnScreen : undefined;
    if (cx) {
      return {
        sessionName: (await threadNameOf(codexDir, id)) ?? path.basename(cx.cwd),
        branch: await branchOf(cx.cwd),
      };
    }
    const sessions = await readSessions(sessionsRoot);
    const dir = await sessionProjectDir(projectsRoot, id, sessions.cwds.get(id));
    const meta: { title?: string; branch?: string; mode?: DecidedMode } = dir
      ? await transcriptMeta(`${dir}.jsonl`)
      : {};
    return { sessionName: sessions.names.get(id) ?? meta.title, branch: meta.branch, mode: meta.mode };
  };

  /**
   * A tab on `/s/<id>` whose session is not the one on screen. The console
   * itself stays single-target — controls, hooks and the follower all aim at
   * the session on screen — so the extra tab gets a read-only view of its own:
   * a file-only ingest into a scratch store and a stream hub of its own, torn
   * down once no tab has read it for a while. The session's per-target log
   * belongs to the console on screen, hence the scratch store.
   */
  interface Secondary { hub: StreamHub; close(): void }
  const secondaries = new Map<string, Promise<Secondary | null>>();
  const openSecondary = async (sessionId: string): Promise<Secondary | null> => {
    const walk = await walkTeams(teamsRoot, sessionsRoot, sessionId, projectsRoot);
    const team = teamOfSession(walk.teams, walk.drivers, await forkChainOf(projectsRoot, sessionId));
    if (!team && !(await sessionProjectDir(projectsRoot, sessionId, walk.sessions.cwds.get(sessionId)))) return null;
    const own = openStore(cli.dbPath, '');
    const snapshot = (): TeamState => {
      const events = own.replay();
      const state = project(events, true);
      const workflows = foldWorkflows(events);
      return {
        ...state,
        leadSessionId: state.leadSessionId || (team?.leadSessionId || sessionId),
        mode: modeOf(state.agents.length, workflows),
        workflows,
        build,
        watching,
        leadReachable: false,
        ...(liveRows ? { sessions: liveRows } : {}),
      };
    };
    const secHub = createStream(snapshot);
    const sink: Store = {
      append(kind, payload, agent) {
        const ev = own.append(kind, payload, agent);
        secHub.publish();
        return ev;
      },
      replay: () => own.replay(),
      setTeam: () => {},
      close: () => {},
    };
    const secIngest = startFileIngest(sink, {
      paths: ingestPaths,
      teamName: team?.name,
      leadSessionId: team ? team.leadSessionId || sessionId : sessionId,
      sessionOnly: !team,
      adoptExistingTeams: false,
    });
    await secIngest.sweep();
    return {
      hub: secHub,
      close() {
        secIngest.close();
        secHub.close();
        own.close();
      },
    };
  };
  const secondaryFor = (sessionId: string): Promise<Secondary | null> => {
    let pending = secondaries.get(sessionId);
    if (!pending) {
      pending = openSecondary(sessionId);
      secondaries.set(sessionId, pending);
      pending.then((s) => { if (!s) secondaries.delete(sessionId); }, () => secondaries.delete(sessionId));
    }
    return pending;
  };
  const showing = (sessionId: string): boolean => sessionId === leadSessionId || sessionId === currentSession;
  const streamFor = async (sessionId: string): Promise<StreamHub | null> => {
    if (showing(sessionId)) return hub;
    // The first tab takes the console; the ones after it read along.
    if (hub.clients === 0 && !switching) {
      const outcome = await selectSession(sessionId);
      if (outcome.ok) return hub;
      if (outcome.reason === 'missing') return null;
    }
    return (await secondaryFor(sessionId))?.hub ?? null;
  };
  /**
   * After the console moved to `target`: the tabs that asked for another
   * session leave the main hub for a secondary of their own, and the tabs
   * that were reading `target` as a secondary join the main hub, controls and
   * all. Clients are handed over on their open sockets, so no tab reconnects
   * and none can race the move by asking for the console back.
   */
  const rehome = async (target: string): Promise<void> => {
    const strays = hub.release((tag) => tag === undefined || tag === target);
    const promoted = secondaries.get(target);
    if (promoted) {
      secondaries.delete(target);
      const sec = await promoted.catch(() => null);
      if (sec) {
        for (const { res, tag } of sec.hub.release(() => false)) hub.adopt(res, tag);
        sec.close();
      }
    }
    for (const { res, tag } of strays) {
      const sec = tag === undefined ? null : await secondaryFor(tag).catch(() => null);
      if (sec) sec.hub.adopt(res, tag);
      else res.end();
    }
  };
  const idleSince = new Map<string, number>();
  const reapSecondaries = (): void => {
    for (const [id, pending] of secondaries) {
      void pending.then((sec) => {
        if (!sec || secondaries.get(id) !== pending) return;
        if (sec.hub.clients > 0) {
          idleSince.delete(id);
          return;
        }
        const since = idleSince.get(id) ?? Date.now();
        idleSince.set(id, since);
        if (Date.now() - since < SECONDARY_IDLE_MS) return;
        secondaries.delete(id);
        idleSince.delete(id);
        sec.close();
      }, () => {});
    }
  };

  /**
   * Only the ingest is rebuilt. The store is RE-POINTED: setTeam already clears
   * the events, loads the target team's log and hands the owner stamp over,
   * while reopening it would orphan the hub's snapshot closure, `live`, and the
   * hook handlers' destructured copy. The rebuild is what matters for the
   * ingest: its mtime marks alone would make the new team's config.json look
   * already-seen, and the sweep would skip it forever.
   */
  const retarget = async (team: string, lead: string): Promise<void> => {
    // Tells the picker a switch is loading, so it shuts instead of offering a
    // pick the select route would refuse.
    hub.publish();
    const gen = ++generation;
    carryByTarget.set(currentTeam || currentSession, ingest.close());
    store.setTeam(team);
    leadSessionId = lead;
    currentTeam = team;
    currentSession = '';
    codexOnScreen = undefined;
    // Dropped, not left to the follower's next tick: these are the OLD team's
    // name and branch, and holding them for even one interval would show the
    // session you just left in the header of the one you switched to. Cleared
    // here so the worst case is a blank field for a moment, not a wrong one.
    leadFacts = {};
    ingest = startIngest(gen, team, lead, carryByTarget.get(team));
    // Answering before the sweep lands would return a console with no team name
    // — which is also what http.ts's team() reads, so a control request racing
    // that window would throw inside sendToInbox's name guard.
    await ingest.sweep();
    await rehome(lead);
    hub.publish();
  };

  const selectTeam = async (team: string): Promise<SelectTeamOutcome> => {
    // A rebuild for nothing is visible, not just wasteful: a fresh ingest has no
    // config until its sweep lands, so the console would blink empty.
    if (team === currentTeam) {
      watch({ kind: 'team', name: team });
      return { ok: true, changed: false };
    }
    // Claimed synchronously with the check, before the reads below await — a
    // second request landing in that window would otherwise pass the guard too.
    // Rejected rather than queued: a queued second click resolves after the
    // first and lands the operator on the team they changed their mind about.
    if (switching) {
      return { ok: false, reason: 'busy', message: `a team switch is already running — retry ${team}` };
    }
    switching = true;
    try {
      let exists = false;
      try {
        exists = (await fs.stat(path.join(teamsRoot, team))).isDirectory();
      } catch {
        // Absent, or vanished under us — either way there is nothing to show.
      }
      if (!exists) return { ok: false, reason: 'missing', message: `no team ${team}` };

      const config = await readJsonSafe<TeamConfig>(path.join(teamsRoot, team, 'config.json'));
      if (!config || typeof config.name !== 'string' || !Array.isArray(config.members)) {
        logError(`select ${team}`, new Error('config.json is missing or unreadable'));
        return {
          ok: false,
          reason: 'missing',
          message: `teams/${team}/config.json is missing or unreadable`,
        };
      }
      await retarget(team, typeof config.leadSessionId === 'string' ? config.leadSessionId : '');
      watch({ kind: 'team', name: team });
      return { ok: true, changed: true };
    } finally {
      // In a finally, so a throw cannot wedge the console into permanent 409s.
      switching = false;
      hub.publish();
    }
  };

  /**
   * The same rebuild as `retarget`, aimed at a session with no team — a session
   * that drives a team directory never gets here, `selectSession` opens it AS
   * that team. The store is re-pointed at a log named for the SESSION:
   * `setTeam` is what clears the previous target's events, and a session id
   * passes its name gate, so the session gets the per-target log every team
   * already gets. `currentTeam` stays empty — there is no team to highlight in
   * the picker.
   */
  const retargetSession = async (sessionId: string): Promise<void> => {
    hub.publish();
    const gen = ++generation;
    carryByTarget.set(currentTeam || currentSession, ingest.close());
    store.setTeam(sessionId);
    leadSessionId = sessionId;
    currentTeam = '';
    currentSession = sessionId;
    codexOnScreen = codexOf(sessionId);
    leadFacts = {};
    ingest = startIngest(gen, undefined, sessionId, carryByTarget.get(sessionId));
    await ingest.sweep();
    // Not left to the follower's next tick: the header would name the session
    // by its id for up to FOLLOW_INTERVAL_MS after every switch.
    leadFacts = await leadFactsOf(sessionId);
    await rehome(sessionId);
    hub.publish();
  };

  type Target = { team: string; lead: string } | { session: string };

  /** Where the watch says the console should be; undefined means stay put. */
  const targetOf = async (walk: TeamWalk): Promise<Target | undefined> => {
    if (watching.kind === 'team') return undefined;
    if (watching.kind === 'session') {
      if (codexSessions.get(watching.id)) return { session: watching.id };
      const id = watching.id;
      const team = teamOfSession(walk.teams, walk.drivers, await forkChainOf(projectsRoot, id));
      return team ? { team: team.name, lead: team.leadSessionId || id } : { session: id };
    }
    if (walk.teams.some((t) => t.name === currentTeam && t.members >= 2 && t.live)) return undefined;
    const team = autoTeam(walk.teams);
    if (team) return { team: team.name, lead: team.leadSessionId };
    const cx = autoCodexTarget({
      claudeLive: walk.sessions.live.size,
      codex: codexSessions.live(),
      current: currentTeam === '' ? currentSession : '',
    });
    return cx ? { session: cx } : undefined;
  };

  const shows = (target: Target): boolean =>
    'team' in target ? target.team === currentTeam : currentTeam === '' && target.session === currentSession;

  const moveTo = (target: Target): Promise<void> =>
    'team' in target ? retarget(target.team, target.lead) : retargetSession(target.session);

  const selectSession = async (sessionId: string): Promise<SelectTeamOutcome> => {
    if (switching) {
      return {
        ok: false,
        reason: 'busy',
        message: `a team switch is already running — retry ${sessionId}`,
      };
    }
    switching = true;
    try {
      if (codexSessions.get(sessionId)) {
        watch({ kind: 'session', id: sessionId });
        const target: Target = { session: sessionId };
        if (shows(target)) return { ok: true, changed: false };
        await moveTo(target);
        return { ok: true, changed: true };
      }
      const walk = await walkTeams(teamsRoot, sessionsRoot, sessionId, projectsRoot);
      const team = teamOfSession(walk.teams, walk.drivers, await forkChainOf(projectsRoot, sessionId));
      if (!team && !(await sessionProjectDir(projectsRoot, sessionId, walk.sessions.cwds.get(sessionId)))) {
        return { ok: false, reason: 'missing', message: `no session ${sessionId}` };
      }
      watch({ kind: 'session', id: sessionId });
      const target: Target = team ? { team: team.name, lead: team.leadSessionId || sessionId } : { session: sessionId };
      // Rebuilding what is already on screen would blank it for a whole sweep.
      if (shows(target)) return { ok: true, changed: false };
      await moveTo(target);
      return { ok: true, changed: true };
    } finally {
      switching = false;
      hub.publish();
    }
  };

  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    clearInterval(follower);
    ingest.close();
    hub.close();
    server.close();
    store.close();
    process.exit(0);
  };
  const stopIdle = async (): Promise<void> => {
    logInfo('no Claude or Codex session is running, stopping');
    watch({ kind: 'auto' });
    await recording;
    stop();
  };

  server.removeAllListeners('request');
  server.on('request', createHttpHandler({
    permits,
    outbox,
    leadSessionId: () => leadSessionId,
    codexSession: () => codexOnScreen,
    hooks: createHookHandlers({
      store: live,
      permits,
      readOnly: cli.readOnly,
      leadSessionId: () => leadSessionId,
      publish: () => hub.publish(),
      onAgentActivity: (agent) => void ingest.drainAgent(agent),
      codex: { sessions: codexSessions, sessionsRoot: codexRoot },
      // Respond first: the hook's curl treats a dropped reply as a crash and
      // runs console-restart.sh, which would bring this console straight back.
      onSessionEnd: (sid) =>
        setTimeout(() => {
          void readSessions(sessionsRoot)
            .then((facts) => {
              // The ending session's own pid still answers while its hooks run.
              facts.live.delete(sid);
              if (facts.live.size === 0 && codexSessions.live().length === 0) return stopIdle();
            })
            .catch((err: unknown) => logError('session end', err));
        }, 250),
    }),
    stream: hub,
    state: publish,
    readOnly: cli.readOnly,
    history: (agent: string) => transcriptHistory(store.replay(), agent),
    lineText: (agent: string, id: string) => transcriptLineText(store.replay(), agent, id),
    planTask: (n: number) => plans.task(n),
    // Only the lead session's own directory is searched: that is the session
    // the ingest scopes runs to, so a run on the frame is a run under it.
    workflowScript: async (runId: string) => {
      const known = new Set(foldWorkflows(store.replay()).map((run) => run.runId));
      const sessions = await readSessions(sessionsRoot);
      const dir = await sessionProjectDir(
        projectsRoot,
        leadSessionId ?? '',
        sessions.cwds.get(leadSessionId ?? '') ?? cli.cwd,
      );
      return dir ? workflowScriptOf(dir, runId, known) : null;
    },
    selectTeam,
    selectSession,
    streamFor,
    generateBrief: async (sessionId: string) => {
      const state = publish();
      if (sessionId !== state.leadSessionId && sessionId !== state.teamName) return null;
      return briefs.generate({ agents: state.agents, tasks: state.tasks });
    },
    onShutdown: stop,
  }));
  console.log(`team8 on http://127.0.0.1:${port}${cli.readOnly ? ' (read-only)' : ''}`);

  /**
   * A console can be running before the team it should show even exists: the
   * launcher starts it on PreToolUse, BEFORE the spawn that writes config.json,
   * and Claude Code gives each new team a fresh directory. The ingest only ever
   * learns one team — handleTeamsJson ignores every other directory once it has
   * one — so without this the console sat on whatever it guessed at startup
   * while the real team filled up beside it, and teammates never appeared.
   *
   * Moves what is shown toward the watch (`targetOf`): a watched session to the
   * team it drives, auto to the newest live team. A held team is never moved.
   */
  let idleTicks = 0;
  const followRealTeam = async (): Promise<void> => {
    if (switching) return;
    // Snapshotted before the listing awaits: retarget/retargetSession bump
    // `generation` synchronously as their first act, so a switch that starts
    // and finishes entirely during the listing below is detectable here even
    // though it also resets `switching` back to false before we resume — the
    // same bug `onTeam`'s `gen !== generation` check guards against.
    const gen = generation;
    const listed = await listLive(teamsRoot, sessionsRoot, projectsRoot, currentTeam || currentSession);
    const walk = listed.walk;
    const codexLive = codexSessions.live();
    const onScreen = codexOnScreen && codexLive.find((s) => s.id === codexOnScreen!.id);
    if (onScreen && codexOnScreen) codexOnScreen = { id: onScreen.id, cwd: onScreen.cwd };
    const rows = [...listed.rows, ...(await codexRows(codexLive, codexDir, currentTeam ? '' : currentSession, codexSubagentsOf))];
    // `claude plugin update` can land a newer build while this one serves.
    build = withInstalled(build, await installedVersion(cli.claudeHome));

    // The listing already resolved both of these off disk for every live row,
    // so caching the current one's costs nothing. The frame's own copies come
    // from the `statusline` hook, which only fires when the console owns the
    // `statusLine` key — an optional install step — so on most machines the
    // header fell back to the directory id while the picker row two lines
    // below it showed the real name. A target that is not live has no row, so
    // its facts come off its own transcript.
    const mine = rows.find((r) => r.current);
    const facts = mine
      ? { sessionName: mine.title, branch: mine.branch, mode: mine.mode }
      : await leadFactsOf(currentTeam ? leadSessionId : currentSession);
    // A switch that landed while the reads above awaited has set its own facts;
    // these are the previous target's, and the rows' `current` flags with them.
    if (gen !== generation) return;
    leadFacts = facts;

    // With no Claude or Codex session running there is nothing to observe, and the
    // console would otherwise sit on whatever it last showed — a dead session
    // over an empty picker. Recorded as `auto` first, so the hook that brings
    // it back for the next session does not reopen the one that is gone.
    idleTicks = walk.sessions.live.size === 0 && codexLive.length === 0 ? idleTicks + 1 : 0;
    if (idleTicks >= IDLE_EXIT_TICKS) {
      await stopIdle();
      return;
    }
    const json = JSON.stringify(rows);
    if (json !== liveRowsJson) {
      liveRows = rows;
      liveRowsJson = json;
      hub.publish();
    }

    // A select can claim `switching` and move the watch while the reads above
    // await, before its retarget bumps `generation`; moving now would race it.
    const asked = watching;
    const target = await targetOf(walk);
    if (switching || gen !== generation || watching !== asked || !target || shows(target)) return;
    switching = true;
    try {
      logInfo(`following ${'team' in target ? target.team : target.session}`);
      await moveTo(target);
    } catch (err) {
      logError('follow', err);
    } finally {
      switching = false;
      hub.publish();
    }
  };

  const follower = setInterval(() => {
    void followRealTeam();
    reapSecondaries();
  }, FOLLOW_INTERVAL_MS);
  follower.unref();
  void followRealTeam();

  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  return 0;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  // The port is held from the first second, so a throw while reading
  // ~/.claude would otherwise leave it answering 503 with nothing behind it,
  // and no hook would ever restart it.
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err: unknown) => {
      logError('boot failed', err);
      process.exit(1);
    });
}
