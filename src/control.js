const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const home = require('node:os').homedir()
const { knobs, prompts, commands } = require('./catalog')
const env = {
  ...process.env,
  PATH:
    home +
    '/.local/bin:' +
    home +
    '/.npm-global/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:' +
    process.env.PATH,
}
async function call(bin, ...args) {
  const { stdout } = await promisify(execFile)(home + '/.local/bin/' + bin, args, {
    env,
    timeout: 6000,
    maxBuffer: 8e6,
  })
  return stdout.trim() ? JSON.parse(stdout) : {}
}
const agents = ['working', 'blocked', 'done', 'idle']
function inspect({ spaces }, status) {
  const space = spaces.find((s) => s.active),
    tab = space?.tabs.find((t) => t.active)
  const panes = tab?.terminals || [],
    current = panes.find((t) => t.pane === status.focused_pane)
  const all = spaces.flatMap((s) => s.tabs.flatMap((t) => t.terminals))
  return { panes, current, space, tab, all, blockedUI: status.overlays?.length > 0 }
}
const simple = {
  sidebar: ['layout.toggle', { id: 'sidebar' }],
  right: ['pane.split', { direction: 'right' }],
  down: ['pane.split', { direction: 'down' }],
  zoom: ['pane.zoom'],
  tab: ['tab.new'],
  shell: ['pane.split', { direction: 'right', argv: ['/bin/zsh', '-l'] }],
  picker: ['mod.open', { name: 'picker' }],
  git: ['mod.open', { name: 'gitview-tab' }],
  newclaude: ['tab.new', { argv: ['claude'] }],
  newcodex: ['tab.new', { argv: ['codex'] }],
  resumeclaude: ['tab.new', { argv: ['claude', '--resume'] }],
  resumecodex: ['tab.new', { argv: ['codex', 'resume'] }],
}
function controller(run = call) {
  const app = (cmd, arg) => run('herdr-app', 'do', cmd, ...(arg ? [JSON.stringify(arg)] : []))
  const read = async () =>
    inspect(...(await Promise.all(['ls', 'status'].map((x) => run('herdr-app', x)))))
  let armed
  async function perform(id, dir = 0, options = {}) {
    const prior = armed
    armed = null
    if (knobs.includes(id)) {
      if (!dir) id = { panes: 'zoom', tabs: 'tab', spaces: 'picker' }[id]
      else if (id !== 'panes')
        return app((id === 'spaces' ? 'space' : 'tab') + (dir > 0 ? '.next' : '.prev'))
    }
    if (simple[id]) return app(...simple[id])
    const { panes, current, all, blockedUI } = await read()
    if (agents.includes(id)) {
      const matches = all.filter((t) => t.status === id)
      if (!matches.length) return 'No matching agent'
      const target = matches[(matches.indexOf(current) + 1) % matches.length]
      return app('agent.focus', { terminal: target.terminal })
    }
    if (!current || blockedUI) return 'Focus a terminal first'
    if (id === 'panes') {
      const target = panes[(panes.indexOf(current) + dir + panes.length) % panes.length]
      return app('pane.focus', { pane: target.pane })
    }
    if (id === 'close') {
      const now = Date.now()
      if (
        prior?.pane === current.pane &&
        prior.terminal === current.terminal &&
        now - prior.at < 3000 &&
        now - prior.at >= 250
      )
        return app('pane.close', { pane: current.pane })
      armed = { ...current, at: now }
      return 'Press again to close'
    }
    if (Object.hasOwn(prompts, id)) {
      if (
        !/^(claude(-code)?|codex)$/i.test(current.app) ||
        !['idle', 'done'].includes(current.status)
      )
        return 'Focus an idle Claude or Codex'
      const message = options.prompt?.trim() || prompts[id]
      return run('hc', 'send', '--if', 'idle', '--', current.terminal, message)
    }
    if (Object.hasOwn(commands, id)) {
      const argv = options.argv ? JSON.parse(options.argv) : commands[id]
      if (!Array.isArray(argv) || !argv[0] || !argv.every((s) => typeof s === 'string'))
        throw Error('Invalid arguments')
      // Keep short-lived commands visible. Pass arguments positionally, never interpolate them into shell code.
      return app('pane.split', {
        direction: 'down',
        pane: current.pane,
        argv: [
          '/bin/sh',
          '-c',
          '"$@"; printf "\\nExit %s · Press Return to close" "$?"; read -r line',
          'deck',
          ...argv,
        ],
      })
    }
    throw Error('Unknown action')
  }
  return {
    read,
    perform,
    cancel: () => {
      armed = null
    },
  }
}
module.exports = { controller, agents, call, env, inspect }
