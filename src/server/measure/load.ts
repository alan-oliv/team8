import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parseLine } from '../../shared/providers/claude';
import { readTrace, type AgentTrace, type Role } from './trace';

export interface SessionFiles { sessionId: string; lead: string; agents: Array<{ name: string; role: Role; path: string }> }

const SUBAGENT_FILE = /^agent-a(.+)-[0-9a-f]{16}\.jsonl$/;

const roleOf = (type: string): Role => (/executor/.test(type) ? 'executor' : /reviewer/.test(type) ? 'reviewer' : 'other');

// The lead's Agent call names a named teammate's definition: that teammate's
// meta.json gives only its own name as agentType. An unnamed subagent's
// meta.json carries its definition as agentType.
function rolesFromLead(lines: string[]): Map<string, Role> {
  const roles = new Map<string, Role>();
  for (const line of lines) {
    const r = parseLine(line);
    const content = r?.type === 'assistant' ? r.message?.content : undefined;
    if (!Array.isArray(content)) continue;
    for (const b of content as Array<{ type?: string; name?: string; input?: { name?: unknown; subagent_type?: unknown } }>) {
      if (b?.type !== 'tool_use' || b.name !== 'Agent' || typeof b.input?.name !== 'string') continue;
      roles.set(b.input.name, roleOf(typeof b.input.subagent_type === 'string' ? b.input.subagent_type : ''));
    }
  }
  return roles;
}

async function readLines(file: string): Promise<string[]> {
  return (await fs.readFile(file, 'utf8')).split('\n');
}

async function firstTimestamp(file: string): Promise<number> {
  for (const line of await readLines(file)) {
    const at = Date.parse(parseLine(line)?.timestamp ?? '');
    if (!Number.isNaN(at)) return at;
  }
  return Infinity;
}

const HEAD_BYTES = 256 * 1024;

// A teammate in its own pane (teammate mode tmux) is a session of its own beside
// the lead's file. Its records name its team and itself; the lead's name neither,
// so the team is found through its roster, or by the name a default team gets.
async function teamsLedBy(claudeHome: string, sessionId: string): Promise<Set<string>> {
  const names = new Set([`session-${sessionId.slice(0, 8)}`]);
  const teams = path.join(claudeHome, 'teams');
  let dirs: string[] = [];
  try {
    dirs = await fs.readdir(teams);
  } catch {
    // No teams folder: the default name is all there is.
  }
  for (const dir of dirs) {
    try {
      const roster = JSON.parse(await fs.readFile(path.join(teams, dir, 'config.json'), 'utf8')) as { leadSessionId?: unknown };
      if (roster.leadSessionId === sessionId) names.add(dir);
    } catch {
      // Not a roster.
    }
  }
  return names;
}

// The pane teammate a session file belongs to, when its team is one of `teams`.
// Only the head is read: the folder can hold hundreds of MB, and the first records carry the names.
async function paneTeammate(file: string, teams: Set<string>): Promise<string | null> {
  const fh = await fs.open(file, 'r');
  try {
    const head = Buffer.alloc(HEAD_BYTES);
    const { bytesRead } = await fh.read(head, 0, HEAD_BYTES, 0);
    for (const line of head.toString('utf8', 0, bytesRead).split('\n')) {
      let r: { teamName?: unknown; agentName?: unknown } | null;
      try {
        r = JSON.parse(line) as typeof r;
      } catch {
        continue;
      }
      if (typeof r?.teamName !== 'string') continue;
      return teams.has(r.teamName) && typeof r.agentName === 'string' ? r.agentName : null;
    }
  } finally {
    await fh.close();
  }
  return null;
}

export async function findSession(claudeHome: string, sessionId: string): Promise<SessionFiles | null> {
  const projects = path.join(claudeHome, 'projects');
  let dirs: string[];
  try {
    dirs = await fs.readdir(projects);
  } catch {
    return null;
  }
  for (const dir of dirs) {
    const lead = path.join(projects, dir, `${sessionId}.jsonl`);
    try {
      await fs.access(lead);
    } catch {
      continue;
    }
    const roles = rolesFromLead(await readLines(lead));
    const subdir = path.join(projects, dir, sessionId, 'subagents');
    let files: string[] = [];
    try {
      files = (await fs.readdir(subdir)).filter((f) => f.endsWith('.jsonl')).sort();
    } catch {
      // A session that never spawned anything has no subagents folder.
    }
    const found: Array<{ name: string; agentType: string; path: string }> = [];
    for (const file of files) {
      let name = SUBAGENT_FILE.exec(file)?.[1] ?? file.replace(/\.jsonl$/, '');
      let agentType = '';
      try {
        const meta = JSON.parse(await fs.readFile(path.join(subdir, file.replace(/\.jsonl$/, '.meta.json')), 'utf8')) as { name?: unknown; agentType?: unknown };
        if (typeof meta.name === 'string') name = meta.name;
        if (typeof meta.agentType === 'string') agentType = meta.agentType;
      } catch {
        // No meta.json: keep the name from the file.
      }
      found.push({ name, agentType, path: path.join(subdir, file) });
    }
    const teams = await teamsLedBy(claudeHome, sessionId);
    for (const file of (await fs.readdir(path.join(projects, dir))).sort()) {
      const sibling = path.join(projects, dir, file);
      if (!file.endsWith('.jsonl') || sibling === lead) continue;
      const name = await paneTeammate(sibling, teams);
      if (name) found.push({ name, agentType: '', path: sibling });
    }
    // The file name's hex is random, so only the first timestamp says which incarnation came first.
    const firstAt = new Map<string, number>();
    for (const f of found) firstAt.set(f.path, await firstTimestamp(f.path));
    found.sort((a, b) => firstAt.get(a.path)! - firstAt.get(b.path)! || 0);
    const seen = new Map<string, number>();
    const agents: SessionFiles['agents'] = [];
    for (const f of found) {
      const role = roles.get(f.name) ?? roleOf(f.agentType);
      const n = (seen.get(f.name) ?? 0) + 1;
      seen.set(f.name, n);
      agents.push({ name: n > 1 ? `${f.name}#${n}` : f.name, role, path: f.path }); // a respawn under the same name
    }
    return { sessionId, lead, agents };
  }
  return null;
}

// A resumed session's file opens with a copy of its parent's history (same
// uuids, sessionId rewritten) before going its own way. A parent that was never
// compacted is copied from its first line, so parent and child each hold the
// other's first uuid; only the child's lines are a run of the other's, then its own.
// ponytail: if a parent kept going after a child copied all of it, each matches the shape against the other,
// so both drop the shared history and it counts in neither; break the tie by file birth time.
async function withoutCopiedHistory(lead: string, lines: string[]): Promise<string[]> {
  const ids = lines.map((l) => parseLine(l)?.uuid);
  const uuids = ids.filter((u): u is string => !!u);
  if (!uuids.length) return lines;
  const dir = path.dirname(lead);
  const copied = new Set<string>();
  for (const file of await fs.readdir(dir)) {
    const sibling = path.join(dir, file);
    if (!file.endsWith('.jsonl') || sibling === lead) continue;
    const bytes = await fs.readFile(sibling); // searched as bytes: the folder can hold hundreds of MB
    if (!bytes.includes(uuids[0])) continue;
    const theirs = new Set(bytes.toString('utf8').split('\n').map((l) => parseLine(l)?.uuid));
    const own = uuids.findIndex((u) => !theirs.has(u));
    if (own <= 0 || uuids.slice(own).some((u) => theirs.has(u))) continue;
    for (const u of uuids.slice(0, own)) copied.add(u);
  }
  return lines.filter((_, i) => !copied.has(ids[i] ?? ''));
}

export async function loadTraces(files: SessionFiles): Promise<AgentTrace[]> {
  const traces = [readTrace('team-lead', 'lead', await withoutCopiedHistory(files.lead, await readLines(files.lead)))];
  for (const a of files.agents) traces.push(readTrace(a.name, a.role, await readLines(a.path)));
  return traces;
}
