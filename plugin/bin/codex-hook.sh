#!/bin/sh
# Every Codex hook team8 registers runs this: post the event to the console and
# print the console's answer.
#
# CONTRACT: always exit 0, always print one JSON value, never write to stderr.
# Codex reads Stop and SubagentStop output as JSON and reports anything else as
# a failed hook; `{}` means "no decision" on every event.
#
# SessionStart also starts the console when none answers, and waits for it:
# Codex keeps no pid file, so the console only knows a session is there once a
# hook from it lands. A SessionStart lost to a console still booting would
# leave the session unknown, and the console would stop itself as idle.
set -u

PORT="${OCTO_PORT:-4823}"
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
ROOT="${OCTO_ROOT:-$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)}"
. "$(dirname "$0")/console-lib.sh"

payload=$(cat 2>/dev/null) || payload=''
[ -n "$payload" ] || { echo '{}'; exit 0; }

# One deadline for everything below: Codex kills a hook at its timeout and
# reports it failed. $1 is that timeout, less a second for SessionStart, whose
# wait and post together would otherwise run right up to it. It counts whole
# seconds, so it is good to about a second.
budget="${1:-5}"
# Anything but digits would stop dash's arithmetic with an error on stderr.
case "$budget" in '' | *[!0-9]*) budget=5 ;; esac
end=$(( $(date +%s) + budget ))
left() { echo $(( end - $(date +%s) )); }

case "$payload" in
  *'"hook_event_name":"SessionStart"'* | *'"hook_event_name": "SessionStart"'*)
    end=$(( end - 1 ))
    if ! console_up && [ "${OCTO_NO_SPAWN:-}" != "1" ]; then
      start_console >/dev/null 2>&1
    fi
    # Up is not ready: a booting console answers its port before it serves /hook.
    # Each probe takes at most a second; three are kept for the post.
    while [ "$(left)" -gt 3 ]; do
      [ -n "$(health_field ok 2>/dev/null)" ] && break
      sleep 0.1
    done
    ;;
esac

out=''
t=$(left)
if [ "$t" -gt 0 ]; then
  out=$(printf '%s' "$payload" | curl -sSf -m "$t" -X POST -H 'content-type: application/json' \
    --data-binary @- "http://127.0.0.1:$PORT/hook" 2>/dev/null) \
    || { (OCTO_PORT=$PORT "$(dirname "$0")/console-restart.sh" >/dev/null 2>&1 &); out=''; }
fi

# Only the console's JSON goes back to Codex; an error page would fail the hook.
case "$out" in
  '{'*) printf '%s\n' "$out" ;;
  *) echo '{}' ;;
esac
exit 0
