#!/bin/sh
# SessionStart hook. The claude() function that /team8:setup installs puts
# $CLAUDE_CONFIG_DIR/team8-herdr/shim first on a lead's PATH. That path is a
# link, re-pointed here at the plugin version this session loaded, so a plugin
# update reaches the shim without rerunning setup. PATH is searched at each
# spawn, so a link fixed at session start is in time for the first teammate.
#
# CONTRACT: always exits 0. A hook that fails must never cost a session.
dir="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/team8-herdr"
if [ -n "${CLAUDE_PLUGIN_ROOT:-}" ]; then
  mkdir -p "$dir" 2>/dev/null && ln -sfn "$CLAUDE_PLUGIN_ROOT/shim" "$dir/shim" 2>/dev/null
fi

# A pane teammate is inside herdr without the shim by design; only a lead is told.
if [ "${HERDR_ENV:-}" = 1 ] && [ -z "${TEAM8_TEAMMATE:-}" ]; then
  case ":$PATH:" in
    *":$dir/shim:"*) ;;
    *) printf '%s\n' '{"systemMessage":"team8: this session is inside herdr but was not started through the claude() function that /team8:setup installs, so its teammates will not open as herdr panes.","hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"team8: this session is inside herdr but was not started through the claude() function that /team8:setup installs, so its teammates will not open as herdr panes. Tell the person this before you spawn a team."}}' ;;
  esac
fi
exit 0
