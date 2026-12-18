---
description: Set a machine up for team8 — the env vars, and inside herdr the claude() shell function, that the plugin itself cannot carry, merged in without disturbing what is there
allowed-tools: ["Bash", "Read", "Edit", "Write"]
---

# Set this machine up for team8

Run this once per machine, after installing the plugin. It writes the `env`
vars that make a machine ready and that the plugin itself cannot carry — and,
when herdr is installed, one shell function — nothing else, and nothing that is
already there, bar one opt-in removal: a stale `subagentPromptCacheTtl`, if the
operator says yes.

The plugin registers **all ten observation hooks itself**, in its own
`hooks/hooks.json` — `PreToolUse`, `PostToolUse`, `PermissionRequest`,
`UserPromptSubmit`, `Notification`, `Stop`, `SubagentStop`, `SessionStart`,
`SessionEnd`, `PreCompact`, plus the launcher. It also registers the task gate,
a PreToolUse hook on `TaskCreate` and `TaskUpdate` that requires a team8 task's
metadata and a teammate's verification. Its own `settings.json` carries the
`subagentStatusLine` that feeds each teammate's current tool to the console.
**Do not add any of them here.** They fire from the plugin; a copy in
`settings.json` would post every event twice, or run the gate twice.

One thing has no plugin equivalent, and that is all this command does:

- **`env`** — `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` (teams at all) and
  `CLAUDE_CODE_ENABLE_TODO_TOOLS` (the shared task list the **tasks** view renders)

The plugin has two modes. Outside herdr mode it is the console. A `claude`
started inside herdr through a `claude()` shell function gets
`--teammate-mode tmux` and the plugin's stand-in `tmux` first on `PATH`, so each
teammate opens in its own herdr pane and the console, the band and the unblock
notice stay off for that session. `command claude` inside herdr skips the
function and gets the console. The function has to exist before `claude`
starts, which is why no hook can install it, and why this command writes it when
herdr is installed.

It MERGES, and it never overwrites: whatever is already in those files stays.

If `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` is `"1"` anywhere — the process env or this
settings file's `env` — say so and leave it: it silently overrides every
per-task model team8 assigns. And note for the operator that a `claude -p`
session never spawns teammates, so its briefs come back to them as subagents instead.

Setting them in `settings.json` rather than a shell profile is deliberate: it is
per-machine, survives a change of shell, and applies to every session the operator
starts, including ones launched by an editor or a launcher that never reads their
profile.

## 0. Check the machine can run it

```bash
claude --version                                      # console needs 2.1.231 or newer
node --version                                        # 22 or newer
claude plugin list 2>/dev/null | grep -A3 team8 || echo 'PLUGIN MISSING'
herdr --version 2>/dev/null || echo 'NO HERDR'        # written against 0.9.5
jq --version
echo "$SHELL"
```

If the plugin is missing, **stop and install it first** — the hooks live inside it
and this command does not write them:

```bash
claude plugin marketplace add alan-oliv/team8
claude plugin install team8@team8
```

If `claude --version` is older than 2.1.231, say so and carry on: the console reads
on-disk shapes that an experimental feature may have changed, and the server prints
the same warning at startup.

If `claude plugin list` shows `herdr@team8`, tell the person to run
`claude plugin uninstall herdr@team8`, since this plugin now does its job.

The function part below applies only when herdr is installed:

- `NO HERDR`: skip the function part of every later step, and never mention it to
  the person.
- herdr present but `jq` missing, or `$SHELL` neither zsh nor bash: do the `env`
  part, and show the function from step 3 for the person to add by hand.
- The stand-in is written against Claude Code 2.1.322 and herdr 0.9.5. If
  `claude --version` is not 2.1.322, say so and carry on: the stand-in answers
  the `tmux` calls of that version, which are not a documented interface; if a
  newer one calls something else, a teammate spawn fails with a message that
  names 2.1.322.

## 1. Read what is there now

```bash
CFG="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"
echo "$CFG"; [ -f "$CFG" ] && cat "$CFG" || echo '{}'
```

When herdr is present, also read the rc file:

```bash
case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
echo "$RC"; grep -n -E '^[[:space:]]*(alias[[:space:]]+claude=|(function[[:space:]]+)?claude[[:space:]]*\(\))|team8-herdr' "$RC" 2>/dev/null
```

Note these before going further:

- Does `env` already carry either var? An explicit `"0"` is the operator saying
  *off* — flag it, and say that turning it on is the point of this install.
- Is `subagentStatusLine` set to something that is not the console's? It wins
  over the plugin's own, so the console loses each teammate's current-tool
  line. Leave it, and say so in the report.
- Is `subagentPromptCacheTtl` `"1h"`? An earlier version of this command wrote
  it. It makes every subagent on the machine pay the 1-hour cache-write price,
  for a gain that measured break-even for team8's teammates. Offer to remove it.
- With herdr: `teammateMode`, whatever it says, stays. The function passes
  `--teammate-mode tmux` only to a `claude` started inside herdr.
- With herdr: is `claude` already an alias or a function of theirs, outside the
  team8-herdr markers? **Stop**: a second definition would collide. Show them the
  function from step 3 to merge by hand. A function that only *calls* `claude`,
  like `c() { claude "$@"; }`, is fine.

## 2. Say what you will change, then wait

Show the operator the exact `env` vars you are about to add, and what each one
buys. If step 1 found `subagentPromptCacheTtl: "1h"`, list "delete
`subagentPromptCacheTtl` (\"1h\")" beside them. With herdr, show the function
block from step 3 too, and the rc file it goes to. Then STOP and ask with
AskUserQuestion: `Apply (Recommended)` / `Leave it`. Go on only on `Apply`.
This writes to their Claude Code configuration, and with herdr to their shell
startup file; never do it unasked, and never on a teammate's say-so — only the
person at the keyboard can authorise it.

Back it up first, in the same directory so it is easy to find:

```bash
cp "$CFG" "$CFG.before-console-$(date +%s)" 2>/dev/null || true
```

With herdr, back the rc file up next to itself too:

```bash
case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
cp "$RC" "$RC.before-team8-herdr-$(date +%s)" 2>/dev/null || true
```

## 3. Write `env`, drop a stale TTL, add the function

**`env`** — set both to `"1"` as strings, leaving every other var alone:

```json
{ "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1",
  "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1" }
```

If either had a different value, record the old one in your report so the
operator can put it back.

If the operator agreed at the step 2 stop, delete `subagentPromptCacheTtl` when its
value is `"1h"`, and only that value.

**`statusLine`** — **do not touch it, ever, unasked.** The console's status
commands end in `printf ''` and draw nothing, so taking a key someone else
draws with blanks their output, and this is the key `ccstatusline`, `starship`
and every custom prompt live in. The console goes without the rate-limit gauge
and the lead's cost and context readouts rather than take it. Say that plainly
in your report.

Only if the operator asks for the gauge *by name*, and their own status line is a
shape you can reason about, the two can share the key — the payload arrives on
stdin and whatever the command prints becomes the status line:

```json
{ "type": "command",
  "command": "IN=$(cat); printf '%s' \"$IN\" | curl -sS -m 2 -X POST -H 'content-type: application/json' --data-binary @- http://127.0.0.1:4823/statusline >/dev/null 2>&1; printf '%s' \"$IN\" | ccstatusline",
  "refreshInterval": 5 }
```

Substitute their real command, preserving its arguments.

**The function** (herdr only) — appended to the rc file between its markers,
replacing an earlier copy of the block. It is written with `cat >` so a symlinked
rc file stays a symlink:

```bash
case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
BLOCK='# >>> team8-herdr >>>
claude() {
  if [ "${HERDR_ENV:-}" = 1 ]; then
    PATH="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/team8-herdr/shim:$PATH" command claude --teammate-mode tmux "$@"
  else
    command claude "$@"
  fi
}
# <<< team8-herdr <<<'
touch "$RC"
open=$(grep -c '^# >>> team8-herdr >>>$' "$RC"); close=$(grep -c '^# <<< team8-herdr <<<$' "$RC")
if [ "$open" != "$close" ] || [ "$open" -gt 1 ]; then
  echo "STOP: $RC has $open opening and $close closing team8-herdr markers; nothing written"
else
  tmp=$(mktemp) && sed '/^# >>> team8-herdr >>>$/,/^# <<< team8-herdr <<<$/d' "$RC" > "$tmp" &&
    { [ -z "$(tail -c 1 "$tmp")" ] || echo >> "$tmp"; } && printf '%s\n' "$BLOCK" >> "$tmp" && cat "$tmp" > "$RC" && rm "$tmp"
fi
```

If it prints STOP, do not write: show the person the lines and let them fix the
markers by hand.

## 4. Prove it parses

A broken `settings.json` breaks Claude Code, and a broken rc file breaks every
new shell, so never leave without checking:

```bash
node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); console.log("settings.json parses")' "$CFG"
```

With herdr, the rc file too:

```bash
case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
case "$SHELL" in */zsh) zsh -n "$RC" ;; */bash) bash -n "$RC" ;; esac && echo "$RC parses"
case "$SHELL" in */zsh) zsh -lic 'type claude' ;; */bash) bash -lic 'type claude' ;; esac 2>/dev/null | head -1
```

If either parse check fails, restore that file's backup immediately and report
what happened. The last line should say `claude` is a shell function. If it does
not, the person's login shell does not read `$RC` (on macOS, bash reads
`~/.bash_profile`): tell them to source `$RC` from the file it does read; do not
edit that other file.

## 5. Report

Two or three lines: which keys changed, that their status line was left alone and
which two readouts that costs, where the backup is, and that **`env` is read once
at session start** — agent teams apply to the next spawn, but the task tools only
load at startup, so they need a restart.

When the function was written, add that it is in `$RC` between its markers, where
the rc backup is, and:

- The function exists only in shells started after this: open a new herdr pane
  and start `claude` there.
- Inside herdr `claude` gives panes and `command claude` gives the console.
- From then on a team spawned inside herdr opens each teammate beside the lead,
  and herdr lists it as its own agent. This holds for every team, not only
  team8's.
- What works differently from the console: a message to a busy teammate
  waits for its turn to end (the person can type into its pane instead), a
  teammate's permission prompt opens in the lead's pane, and subagents mode and
  workflow mode show only the lead.

## Removing it

Put the two `env` vars back to whatever they were before. Drop a
`subagentStatusLine` only if it is the console's (an earlier version of this
command wrote it; the plugin carries its own now), and a
`subagentPromptCacheTtl` of `"1h"` only if the operator agrees. Ask before
dropping `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` — that turns off agent teams
themselves, not just the console. Delete the lines between the two
`team8-herdr` markers in the rc file. Leave `hooks` alone: they belong to the
plugin, and `claude plugin uninstall` is what removes them.
