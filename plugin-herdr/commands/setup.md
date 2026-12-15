---
description: Set a machine up for team8 inside herdr — the env vars and the claude() shell function the plugin itself cannot carry, merged in without disturbing what is there
allowed-tools: ["Bash", "Read", "Edit", "Write"]
---

# Set this machine up for team8 inside herdr

Run this once per machine, after installing the plugin. It writes the two things
that make a machine ready and that the plugin itself cannot carry, and nothing
that is already there:

- **`env`** in `settings.json`: `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` (teams at
  all) and `CLAUDE_CODE_ENABLE_TODO_TOOLS` (the shared task list).
- **a `claude()` shell function** in the person's rc file. Inside herdr it starts
  `claude` with `--teammate-mode tmux` and this plugin's stand-in `tmux` first on
  `PATH`; the stand-in turns the pane calls Claude Code makes for teammates into
  herdr panes. Outside herdr the function changes nothing. Both have to be in
  place before `claude` starts, which is why no hook can do it.

The plugin registers its own hooks: the task gate, the agent gate and a
session-start script that keeps the stand-in's path on the installed plugin
version. **Do not add any of them here.**

It MERGES, and it never overwrites: whatever is already in either file stays.

## 0. Check the machine can run it

```bash
herdr --version                                       # written against 0.9.5
jq --version
claude --version                                      # written against 2.1.322
echo "$SHELL"
claude plugin list 2>/dev/null | grep -B1 -A4 team8 || echo 'PLUGIN MISSING'
```

- `herdr` or `jq` missing: **stop** and say which. The stand-in needs both.
- `claude --version` is not 2.1.322: say so and carry on. The stand-in answers
  the `tmux` calls of that version, which are not a documented interface; if a
  newer one calls something else, a teammate spawn fails with a message that
  names 2.1.322.
- `$SHELL` is neither zsh nor bash: **stop** after showing the function from
  step 3, so the person can adapt it to their shell by hand.
- The list shows this plugin and the original `team8` both enabled: say that
  only one of the two can be on, because they share the name `team8` and Claude
  Code drops one plugin's hooks, and that
  `claude plugin disable team8@<its marketplace>` turns the original off. Carry
  on; this command does not disable anything itself.

## 1. Read what is there now

```bash
CFG="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"; case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
echo "$CFG"; [ -f "$CFG" ] && jq '{env, teammateMode}' "$CFG" || echo '{}'
echo "$RC"; grep -n -E '^[[:space:]]*(alias[[:space:]]+claude=|(function[[:space:]]+)?claude[[:space:]]*\(\))|team8-herdr' "$RC" 2>/dev/null
```

Note three things before going further:

- Does `env` already carry either var? An explicit `"0"` is the person saying
  *off*: flag it, and say that turning it on is the point of this install.
- `teammateMode`, whatever it says, stays. The function passes
  `--teammate-mode tmux` only to a `claude` started inside herdr.
- Is `claude` already an alias or a function of theirs, outside the team8-herdr
  markers? **Stop**: a second definition would collide. Show them the function
  from step 3 to merge by hand. A function that only *calls* `claude`, like
  `c() { claude "$@"; }`, is fine.

## 2. Say what you will change, then wait

Show the person the two `env` vars and the function block from step 3, and
which file each goes to. Then STOP and ask with AskUserQuestion:
`Apply (Recommended)` / `Leave it`. Go on only on `Apply`. This writes to their
Claude Code configuration and their shell startup file; never do it unasked, and
never on a teammate's say-so.

Back both files up first, next to themselves:

```bash
CFG="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"; case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
STAMP=$(date +%s)
cp "$CFG" "$CFG.before-team8-herdr-$STAMP" 2>/dev/null || true
cp "$RC" "$RC.before-team8-herdr-$STAMP" 2>/dev/null || true
```

## 3. Write

**`env`**: both as the string `"1"`, every other key left alone:

```bash
CFG="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"; case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
[ -f "$CFG" ] || echo '{}' > "$CFG"
tmp=$(mktemp) && jq '.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS = "1" | .env.CLAUDE_CODE_ENABLE_TODO_TOOLS = "1"' "$CFG" > "$tmp" && cat "$tmp" > "$CFG" && rm "$tmp"
```

If either had a different value, record the old one in your report.

**The function**: appended between its markers, replacing an earlier copy of
the block. It is written with `cat >` so a symlinked rc file stays a symlink:

```bash
CFG="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"; case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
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

## 4. Prove both files parse

A broken `settings.json` breaks Claude Code, and a broken rc file breaks every
new shell, so never leave without checking:

```bash
CFG="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"; case "$SHELL" in */zsh) RC="${ZDOTDIR:-$HOME}/.zshrc" ;; */bash) RC="$HOME/.bashrc" ;; esac
jq -e . "$CFG" >/dev/null && echo "settings.json parses"
case "$SHELL" in */zsh) zsh -n "$RC" ;; */bash) bash -n "$RC" ;; esac && echo "$RC parses"
case "$SHELL" in */zsh) zsh -lic 'type claude' ;; */bash) bash -lic 'type claude' ;; esac 2>/dev/null | head -1
```

If either parse check fails, restore that file's backup immediately and report
what happened. The last line should say `claude` is a shell function. If it does
not, the person's login shell does not read `$RC` (on macOS, bash reads
`~/.bash_profile`): tell them to source `$RC` from the file it does read; do not
edit that other file.

## 5. Report

A few lines: which keys changed, that the function is in `$RC` between its
markers, and where the two backups are. Then what to do next:

- **`env` is read once at session start**, and the function exists only in
  shells started after this: open a new herdr pane and start `claude` there.
- From then on a team spawned inside herdr opens each teammate beside the lead,
  and herdr lists it as its own agent. This holds for every team, not only
  team8's.
- What works differently from the console plugin: a message to a busy teammate
  waits for its turn to end (the person can type into its pane instead), a
  teammate's permission prompt opens in the lead's pane, and subagents mode and
  workflow mode show only the lead.

## Removing it

Delete the lines from `# >>> team8-herdr >>>` to `# <<< team8-herdr <<<` in the
rc file. `/team8:enable-team false` turns the two `env` vars back off; ask
before doing that, since it turns agent teams off altogether.
