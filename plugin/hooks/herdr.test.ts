import { expect, mock, test, type TestBody } from 'claude-code/testing'

const SHIM = '/home/me/.claude/team8-herdr/shim'
const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 9 }, view: {} }

// The test's own $ has no env noun, so the rule is read through what it gates:
// in herdr mode the band hook hands on and draws no line of its own.
async function inHerdr([$, on]: Parameters<TestBody>, env: Record<string, string>) {
  mock.env(on, env)
  on('ui.render', () => ({ type: 'Box' }))
  const band = await $.ui.mount({ plugin: 'team8', surface: 'terminal', component: 'AbovePrompt', props: BAND })
  return !(await band.find({ type: 'Text', text: /team8/ }))
}

test('a lead started through the claude() function inside herdr is in herdr mode', async (...t) => {
  expect(await inHerdr(t, { HERDR_ENV: '1', HOME: '/home/me', PATH: `${SHIM}:/usr/bin` })).toBe(true)
})

test('the shim is looked for under CLAUDE_CONFIG_DIR when it is set', async (...t) => {
  expect(await inHerdr(t, { HERDR_ENV: '1', HOME: '/home/me', CLAUDE_CONFIG_DIR: '/cfg', PATH: '/usr/bin:/cfg/team8-herdr/shim' })).toBe(true)
})

test('a pane teammate is in herdr mode without the shim', async (...t) => {
  expect(await inHerdr(t, { TEAM8_TEAMMATE: 'delta@session-c96d3e91', PATH: '/usr/bin' })).toBe(true)
})

test('inside herdr without the function is a console session', async (...t) => {
  expect(await inHerdr(t, { HERDR_ENV: '1', HOME: '/home/me', PATH: '/usr/bin' })).toBe(false)
})

test('the shim on PATH outside herdr is a console session', async (...t) => {
  expect(await inHerdr(t, { HOME: '/home/me', PATH: `${SHIM}:/usr/bin` })).toBe(false)
})
