#!/bin/sh
# SessionStart hook. The claude() function that /team8:setup installs puts
# $CLAUDE_CONFIG_DIR/team8-herdr/shim first on a lead's PATH. That path is a
# link, re-pointed here at the plugin version this session loaded, so a plugin
# update reaches the shim without rerunning setup. PATH is searched at each
# spawn, so a link fixed at session start is in time for the first teammate.
#
# It runs in every session and says nothing: a lead inside herdr that was not
# started through the function is a console session, by its own choice.
#
# CONTRACT: always exits 0. A hook that fails must never cost a session.
dir="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/team8-herdr"
if [ -n "${CLAUDE_PLUGIN_ROOT:-}" ]; then
  mkdir -p "$dir" 2>/dev/null && ln -sfn "$CLAUDE_PLUGIN_ROOT/shim" "$dir/shim" 2>/dev/null
fi
exit 0
