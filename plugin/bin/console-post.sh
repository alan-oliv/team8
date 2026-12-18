#!/bin/sh
# One observation hook: hand the event on stdin to the console.
#
# CONTRACT: always exits 0 and never writes to stderr, so a console that is not
# running costs a discarded connection refusal and not a hook-error notice on
# every tool call. The console's answer goes to stdout, where Claude Code reads
# it. Any failed POST hands off to console-restart.sh.
#
# In herdr mode it must not reach a console another session started: the
# permission hook waits on the console, and would hold this session's prompt in
# a browser nobody is watching.
. "$(dirname "$0")/herdr-mode.sh"
herdr_mode && exit 0

PORT="${OCTO_PORT:-4823}"
curl -sS -m "${1:-5}" -X POST -H 'content-type: application/json' --data-binary @- \
  "http://127.0.0.1:$PORT/hook" 2>/dev/null || OCTO_PORT=$PORT "$(dirname "$0")/console-restart.sh"
exit 0
