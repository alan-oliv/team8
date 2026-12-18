<h1 align="center">Team<img src="src/web/images/favicon.svg" height="28" alt="8" /></h1>

<p align="center">A live browser console for Claude Code, one screen for any session:
solo, running subagents, coordinating a team of teammates, or driving a workflow.</p>

## The problem

Running more than one Claude Code session at a time means tabbing between
terminals: one window per teammate, another for the workflow, another for
whatever you started solo. Coordinating a team that way is worse than running
one agent alone: nothing tells you who's burning context, who's blocked, or
what's waiting on you, until you go look. Team8 is the cockpit for a team's
actual state, in one screen.

<img src="docs/demo.gif" alt="team8 demo" />

It starts itself the moment Claude spawns a team or a workflow, nothing to run
by hand. From there, the switcher in the header lists every other session on the
machine too, solo ones included, so you can hop to any of them without leaving
the browser.

## Native Claude Code, on one screen

None of this is new capability. Agent teams, subagents, workflows and the shared
task list are all native to Claude Code. Team8 just gives what's already
happening a shared screen.

Every teammate keeps its own conversation and transcript, team8 just puts them
side by side. Every task carries a model tier (`opus`, `sonnet` or `haiku`) and
an effort sized to the work by whoever created it, plus real `blockedBy`
dependencies, so finishing one task unblocks whatever was waiting on it. The
lead, meaning you, can message any teammate directly, ask it to wrap up or
stop, or answer a permission prompt, without switching back to a terminal.

## Three modes, one screen

What's running decides the mode. A bare session is subagents mode, two or more
teammates make it a team, and a `Workflow` call gets its own mode with no
roster at all.

### Subagents mode

Any single Claude Code session, no team required. This is the mode for solo
work, or a session driving ordinary subagents (`Explore`, parallel search
agents, and the like).

<table>
<tr>
<td rowspan="4" width="360"><img src="docs/subagents.png" width="360" alt="Subagents mode, trace view"></td>
<td><code>stream</code></td>
<td>that session's own live transcript</td>
</tr>
<tr>
<td><code>trace</code></td>
<td>a timeline of every subagent it dispatched: model, elapsed, tokens, cost, nested by call depth (shown once it has spawned at least one)</td>
</tr>
<tr>
<td><code>tasks</code></td>
<td>the session's own task list, every task the session's, with dependencies and progress</td>
</tr>
<tr>
<td><code>usage</code></td>
<td>one ledger row per Task call: model, time, tools, tokens, what reached the parent, cost, and which call is the lever</td>
</tr>
</table>

### Teammate mode

An agent team, two or more members.

<table>
<tr>
<td rowspan="3" width="360"><img src="docs/teammates.png" width="360" alt="Teammate mode, wall view"></td>
<td><code>wall</code></td>
<td>one transcript column per teammate, lead pinned on the left</td>
</tr>
<tr>
<td><code>overview</code></td>
<td>a generated brief, where the work stands, and one row per agent: the task it claimed, what it's doing now, what it last reported</td>
</tr>
<tr>
<td><code>comms</code></td>
<td>an <code>everyone</code> room carrying the whole team's traffic, with per-pair inbox threads below it</td>
</tr>
<tr>
<td></td>
<td><code>tasks</code></td>
<td>the shared task list, model, dependencies, state</td>
</tr>
<tr>
<td></td>
<td><code>trace</code></td>
<td>one lifeline per teammate on the session clock: state over time, with spawns, messages, task claims, task closes and tool errors as marks, and a detail strip for the focused one</td>
</tr>
<tr>
<td></td>
<td><code>grid</code></td>
<td>six panes at once, for a wide monitor</td>
</tr>
<tr>
<td></td>
<td><code>usage</code></td>
<td>spend by model, cache-hit ratio, cost per task and per hour</td>
</tr>
</table>

Across the bottom, `NEEDS YOU` collects everything blocked on a human.

### Workflow mode

A `Workflow` tool run. Its agents never join a team roster, so this mode has
no comms and no composer, just the run.

<table>
<tr>
<td rowspan="3" width="360"><img src="docs/workflow.png" width="360" alt="Workflow mode, run view"></td>
<td><code>run</code></td>
<td>agents grouped by phase</td>
</tr>
<tr>
<td><code>agents</code></td>
<td>the ephemeral roster</td>
</tr>
<tr>
<td><code>script</code></td>
<td>the persisted script, with the resume model drawn on it</td>
</tr>
<tr>
<td></td>
<td><code>journal</code></td>
<td>each agent's actual return value, <code>null</code> included</td>
</tr>
<tr>
<td></td>
<td><code>usage</code></td>
<td>the run's token occupancy against what it actually billed</td>
</tr>
</table>

## Install

Three steps on a new machine, then restart:

```bash
claude plugin marketplace add alan-oliv/team8
claude plugin install team8@team8
# then, inside Claude Code:
/team8:setup
```

`/team8:setup` is namespaced to the plugin on purpose, the bare `/setup` works
too until some other plugin also ships one. Same reasoning as `/team8:console`
below.

Needs Node 22+ and `curl`, which you already have if Claude Code runs, on
macOS or Linux. The console needs Claude Code `2.1.231` or newer: agent
teams are experimental, and the files team8 reads can change shape between
releases. On an older version it still runs, but warns at startup.

`/team8:setup` writes the one thing a plugin has nowhere to put: the `env`
vars that turn on agent teams (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS`) and
the task list (`CLAUDE_CODE_ENABLE_TODO_TOOLS`), one list shared by the whole
team, each entry claimed and closed by whichever teammate picks it up. The
`subagentStatusLine` that feeds each teammate's current tool to the console
ships in the plugin's own `settings.json`. Setup merges into your existing
`settings.json` without touching anything already there, backs the file up
next to itself first, and shows you exactly what it's about to write before it
writes anything.

Restart Claude Code afterwards: `env` is read once at session start.

Open it any time with `/team8:console` (`/console` also works, same as
`/team8:setup` above): it opens the console on the session you run it from,
starting or upgrading it only when needed. The URL is
`http://127.0.0.1:4823/s/<session id>`. A tab on that URL always shows that
session: the first one open holds the console, and a tab opened on another
session reads along read-only until you pick its session in the picker, which
hands it the console. A tab on the bare URL follows whatever the console shows.

## Codex

The console also shows sessions of OpenAI's Codex CLI: the stream, the subagents a session spawns, tokens and cost at OpenAI's list rates. From the browser you can send it a prompt and answer its permission requests.

Set it up once, with `codex` installed:

1. Run `/team8:setup` in Claude Code (or `npm run setup -- --yes` from a checkout). It adds the console's hooks to `~/.codex/hooks.json` and keeps a copy of the file it found as `hooks.json.team8.bak`.
2. Open Codex, type `/hooks`, and trust the team8 entries. Codex does not run a hook until you do.

From then on a Codex session starts the console if it is not running and appears in the session picker, marked `codex`. A Codex terminal killed without closing the session sends no word that it ended, so its row stays in the picker, and keeps the console running, for up to 60 minutes.

What a Codex session does not have:

- Stop and Esc. Codex has no command to interrupt a turn from outside.
- Teams, tasks and messages between agents. Those are Claude Code's agent teams.
- The billed total and rate-limit gauges, which come from Claude Code's status line. Cost is an estimate from token counts.

A prompt from the browser is delivered with `codex queue`, which starts a turn on a session that is open and idle.

To remove the hooks: `npm run uninstall -- --yes` from a checkout, or delete the entries whose command names `codex-hook.sh` from `~/.codex/hooks.json`.

## Inside herdr

If you run Claude Code inside [herdr](https://herdr.dev), install `herdr@team8`
instead. It is the same skills, agents and gates with no browser console: each
teammate opens in its own herdr pane beside the lead, and herdr lists it as its
own agent.

```bash
claude plugin marketplace add alan-oliv/team8
claude plugin install herdr@team8
# if the original is installed, turn it off: only one of the two can be on
claude plugin disable team8@team8
# then, inside Claude Code:
/team8:setup
```

The skills keep their names (`/team8:plan`, `/team8:run`, and the rest), which
is why only one of the two plugins can be enabled at a time.

`/team8:setup` here writes the same two `env` vars, plus a `claude()` function
in your `~/.zshrc` or `~/.bashrc`. Inside herdr that function starts `claude`
with `--teammate-mode tmux` and a stand-in `tmux` first on its `PATH`; the
stand-in turns the pane calls Claude Code makes for teammates into herdr panes.
Outside herdr the function changes nothing. Open a new herdr pane afterwards
and start `claude` as usual.

What is different from the console plugin:

- No console, no terminal band and no unblock notice: the lead dispatches the
  next wave when a teammate's turn ends.
- A message to a busy teammate waits for its turn to end. You can type into its
  pane instead.
- Only teammates get panes. Subagents mode and workflow mode run as before and
  show only the lead.
- A teammate's permission prompt opens in the lead's pane.
- herdr shows the lead as working for as long as any teammate is alive.

Needs `jq`, on macOS or Linux. Written against Claude Code `2.1.322` and herdr
`0.9.5`: the stand-in answers the `tmux` calls of that Claude Code version,
which are not a documented interface, and it stops with a message naming that
version if a newer one calls something it does not know.

## Updating

```bash
claude plugin update team8@team8
```

The next session you start replaces a console running an older build, on
whatever it was showing, and `/team8:console` does the same from the session
you are in. Replacing it loses nothing: the console rebuilds its screen from
its own log. The header shows which build serves, amber when a newer one is
installed.

## How it works

The plugin registers hooks on ten Claude Code events (tool calls, permission
requests, prompts, stops, session start and end, compaction). Each one POSTs
the event to the console on `127.0.0.1:4823`, the same port on every
machine. Beyond that, the console reads what Claude Code already writes to
disk under `~/.claude` (or `$CLAUDE_CONFIG_DIR`): team configs, transcripts,
inboxes and the task list.

A hook that finds no console running exits 0 and gets out of the way. The
console never shuts itself down, so if it crashed or was killed, the next
hook brings it back on whatever it was showing. One that has never run on
this machine is left alone until a team, a workflow or `/team8:console`
starts it.

The server binds to localhost only and rejects requests from other origins,
so a web page open in your browser can't drive it. It makes one outbound
call of its own: the overview brief, which runs `claude -p` on `haiku`
through your existing Claude Code login, at most once a minute (about
$0.005 a run).

## Skills

Five skills fire on their own, when the work calls for them.

`team8:plan` takes an idea to an approved spec with you, then writes the plan
in the same session, a task at a time, with a progress line after each and a
`plan` tab in the console that fills in as it goes. What comes back to you is
the task table and a file path, and the run starts in the same turn.
`/team8:plan --skip-reviews <request>` takes every recommended answer itself
and stops only to ask the mode.

`team8:reproduce` takes a bug report to reproduced, not reproduced or blocked
before anyone designs a fix. It reads every attachment first, asks before it
touches production, and records each browser repro as a video from a script
you can re-run after the fix.

`team8:tasks` sets the contract a task needs before it's handed off: a
description that stands alone, real `blockedBy` dependencies, and a
`model`/`effort` sized to the work. If tickets arrive without a plan, it first
checks whether each one has enough to go straight to a PR, and sends any that
don't through `team8:plan` on their own.

`team8:run` turns settled work into tasks and teammates: how many teammates,
the dispatch contract, and the branch shape the dependency graph implies.

`team8:multiple-code-reviews` reviews a batch of pull requests with one
teammate per PR, then lets you pick which comments go out on each PR and
whether to approve, comment, request changes or post nothing. On your own PRs
the findings you pick get fixed and pushed instead.

A sixth is a plain toggle. Claude doesn't reach for it on its own, you call it
by name: `/team8:enable-team true` or `/team8:enable-team false` flips the
same two `env` vars `/team8:setup` writes.

Don't want Claude reaching for one of these on its own? Turn it off per skill,
no plugin changes needed, in `~/.claude/settings.json` (or the project's
`.claude/settings.json`):

```json
{ "skillOverrides": { "team8:tasks": "off" } }
```

`off` hides it entirely, `user-invocable-only` keeps it reachable by name
(`/team8:tasks`) but out of Claude's own judgement.

## Uninstall

```bash
# inside Claude Code, while the plugin is still installed:
/team8:enable-team false
# then:
claude plugin uninstall team8@team8
```

That turns agent teams and the task list back off and removes the hooks and
the plugin's status line. A `subagentStatusLine` or `subagentPromptCacheTtl`
an earlier setup added stays in `settings.json` until you delete it. Setup's
backup sits next to the file as `settings.json.before-console-<timestamp>`.

## Development

```bash
npm install
npm run dev        # server on :4823 with watch, plus the Vite dev server
npm test
npm run typecheck
npm run build      # rebuilds plugin/dist and the copies in plugin-herdr
```

`plugin/dist` is committed on purpose: the plugin ships as files and nothing
builds on the user's machine. You don't commit it yourself: every green push to
`main` rebuilds it and commits it with the patch version bump. A local
`npm run build` leaves it modified; discard that with `git checkout -- plugin/dist`.

The copies in `plugin-herdr/` (`skills`, `agents`, `dist`, the two gates and
`measure.md`) follow the same rule: `npm run build` refreshes them from
`plugin/`, and the bump commits them.
