#!/bin/sh
# PreToolUse gate on TaskCreate and TaskUpdate. It reads only the call's own
# input, never a task file, so it cannot read the wrong list and it leaves
# other sessions' task lists alone:
# - a TaskCreate carrying any of team8's four metadata keys must carry all
#   four; one carrying none of them is not team8's (a todo list, a checklist);
# - a teammate's TaskUpdate to completed must carry metadata.verified in that
#   same call; the lead's own completions carry no agent_id and pass. A
#   teammate's agent_id is name@team on older builds and a<name>-<16 hex> on
#   2.1.296; a plain subagent's is a<hex> with no hyphen, so it passes.
#   A teammate in its own pane (teammate mode tmux, as under plugin-herdr) is a
#   process of its own, so its hooks carry no agent_id at all; the herdr shim
#   names it in TEAM8_TEAMMATE (name@team), which stands in when agent_id is absent.
#
# CONTRACT: exit 2 blocks the call and returns stderr to the model as the
# reason, exit 0 allows it. A broken gate must never block work, so anything
# short of a clean read falls through to exit 0.
set -u

payload=$(cat 2>/dev/null) || exit 0
[ -n "$payload" ] || exit 0

command -v jq >/dev/null 2>&1 || exit 0

reason=$(printf '%s' "$payload" | jq -r --arg tm "${TEAM8_TEAMMATE:-}" '
  (.tool_input // {}) as $in
  | ($in.metadata // {}) as $m
  | if .tool_name == "TaskCreate" then
      ["complexity", "model", "effort", "why"] as $keys
      | [$keys[] | select((($m[.] // "") | tostring) == "")] as $missing
      | if ($missing | length) > 0 and ($missing | length) < ($keys | length)
        then "TaskCreate: metadata is missing \($missing | join(", ")) — a team8 task carries complexity, model, effort and why (team8:tasks)"
        else empty end
    elif .tool_name == "TaskUpdate" and $in.status == "completed"
      and ((.agent_id // $tm) | test("@|^a.+-[0-9a-f]{16}$"))
      and ((($m.verified // "") | tostring) == "") then
      "task #\($in.taskId): put metadata.verified \"<command> → <result>\" in the same TaskUpdate that sets status completed"
    else empty end
' 2>/dev/null) || exit 0

[ -n "$reason" ] || exit 0
echo "$reason" >&2
exit 2
