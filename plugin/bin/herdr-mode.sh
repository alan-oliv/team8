# Sourced by console-lib.sh and console-post.sh. In herdr mode a session's
# teammates are herdr panes and it has no console: it was started through the
# claude() function /team8:setup installs, or it is one of those panes.
herdr_mode() {
  [ -n "${TEAM8_TEAMMATE:-}" ] && return 0
  [ "${HERDR_ENV:-}" = 1 ] || return 1
  case ":$PATH:" in
    *":${CLAUDE_CONFIG_DIR:-$HOME/.claude}/team8-herdr/shim:"*) return 0 ;;
  esac
  return 1
}
