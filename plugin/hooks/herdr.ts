import type { EngineInterface } from 'claude-code'

let answer: Promise<boolean> | undefined

// The same rule as plugin/bin/herdr-mode.sh: a pane teammate, or a lead the
// claude() function from /team8:setup started inside herdr.
async function read($: EngineInterface): Promise<boolean> {
  if (await $.env.get('TEAM8_TEAMMATE')) return true
  if ((await $.env.get('HERDR_ENV')) !== '1') return false
  const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) || `${await $.env.get('HOME')}/.claude`
  return `:${await $.env.get('PATH')}:`.includes(`:${dir}/team8-herdr/shim:`)
}

// The environment is fixed for the life of the process, so one read serves every hook.
export function inHerdr($: EngineInterface): Promise<boolean> {
  return (answer ??= read($).catch(() => false))
}
