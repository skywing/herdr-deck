const WebSocket = require('ws'),
  { Worker } = require('node:worker_threads')
const { uuid, items, knobs } = require('./catalog'),
  { svg } = require('./display')
const { controller, agents, call } = require('./control')
const { codex, metrics, compact } = require('./usage')
const local = require('./omlx')
function plugin(send, control = controller(), readLocal = local.reader()) {
  let snapshot = local.empty(),
    pending = null
  function poll(force = false) {
    if (!force && ![...instances.values()].some((i) => i.active && local.localKeys.includes(i.id)))
      return
    if (!pending)
      pending = readLocal(force)
        .then((data) => {
          snapshot = data
          paint()
        })
        .finally(() => {
          pending = null
        })
    return pending
  }
  const instances = new Map()
  let view,
    stats,
    live,
    cwd,
    scanBusy = false,
    limitBusy = false,
    viewBusy = false,
    queue = Promise.resolve(),
    armedUntil = 0
  const key = (m) => [m.uuid, m.key, m.actionid].join('|')
  function report(m, message) {
    send({ cmd: 'toast', uuid, actionid: m.actionid, key: m.key, msg: message })
  }
  function paint() {
    const values = metrics(stats, live, view?.current, cwd)
    Object.assign(values, snapshot.values)
    for (const name of agents)
      values[name] = [
        view ? view.all.filter((t) => t.status === name).length : '—',
        view ? 'agents' : 'Offline',
      ]
    if (armedUntil > Date.now()) values.close = ['Again', 'to close']
    for (const i of instances.values()) {
      if (!i.active) continue
      const data = values[i.id],
        stamp = JSON.stringify(data)
      if (i.last === stamp) continue
      i.last = stamp
      const ctx = { uuid: i.uuid, key: i.key, actionid: i.actionid }
      const state = data
        ? {
            type: 1,
            data:
              'data:image/svg+xml;base64,' + Buffer.from(svg(i.id, '', data)).toString('base64'),
          }
        : { type: 0, state: 0 }
      send({
        cmd: 'state',
        uuid,
        param: { statelist: [{ ...ctx, ...state, showtext: false, textData: '' }] },
      })
    }
  }
  async function refresh() {
    if (viewBusy) return
    viewBusy = true
    try {
      view = await control.read()
      cwd = null
      if (/^codex/i.test(view.current?.app) && !view.space.machine)
        cwd = (await call('hc', 'ls')).terminals.find(
          (t) => t.address === view.current.terminal,
        )?.cwd
    } catch {
      view = null
    } finally {
      viewBusy = false
      paint()
    }
  }
  async function usage() {
    if (scanBusy) return
    scanBusy = true
    const worker = new Worker(require.resolve('./usage'), { workerData: 'scan' })
    worker.on('message', (d) => {
      stats = d
      paint()
    })
    worker.on('error', () => {
      stats = null
      paint()
    })
    worker.on('exit', () => {
      scanBusy = false
    })
  }
  async function sync() {
    if (limitBusy) return
    limitBusy = true
    try {
      const l = await codex()
      if (l) live = l
    } finally {
      limitBusy = false
      paint()
    }
  }
  function detail(id) {
    const v = metrics(stats, live, view?.current, cwd)
    if (/^(claude|codex)/.test(id)) {
      const n = id.replace(/[57]$/, '')
      return (
        n +
        ' · 5h ' +
        v[n][0] +
        ' left (' +
        v[n][1] +
        ') · 7d ' +
        v[n + '7'][0] +
        ' left (' +
        v[n + '7'][1] +
        ')'
      )
    }
    if (id === 'history')
      return stats
        ? Object.entries(stats.days)
            .map(([d, s]) => d.slice(5) + '  ' + compact(s.ct + s.xt))
            .join('  /  ')
        : 'Loading history'
    if (id === 'ct' || id === 'xt')
      return (
        items[id].name + ' · ' + (Object.values(stats?.days || {}).at(-1)?.[id] ?? '—') + ' tokens'
      )
    if (v[id]) return items[id].name + ' · ' + v[id].join(' ')
  }
  async function execute(m, id, dir, options) {
    armedUntil = 0
    if (id !== 'close') control.cancel()
    if (local.localKeys.includes(id)) {
      if (id === 'mlweb') return local.dashboard()
      await poll(id === 'mlserver')
      return report(
        m,
        snapshot.details[id] || items[id].name + ' · ' + snapshot.values[id].join(' '),
      )
    }
    if (id === 'refresh') {
      usage()
      sync()
      refresh()
      return report(m, 'Refreshing usage')
    }
    const info = detail(id)
    if (info) return report(m, info)
    const result = await control.perform(id, dir, options)
    if (typeof result === 'string') {
      if (result === 'Press again to close') {
        armedUntil = Date.now() + 3000
        setTimeout(paint, 3050)
      }
      report(m, result)
    }
    paint()
  }
  function message(m) {
    if (
      ![
        'add',
        'clear',
        'setactive',
        'paramfromapp',
        'run',
        'keydown',
        'keyup',
        'dialdown',
        'dialup',
        'dialrotate',
      ].includes(m.cmd)
    )
      return
    send({ ...m, code: 0 })
    if (m.cmd === 'clear') {
      for (const i of m.param || []) instances.delete(key(i))
      control.cancel()
      armedUntil = 0
      return
    }
    const id = m.uuid?.slice(uuid.length + 1)
    if (!Object.hasOwn(items, id) || m.uuid !== uuid + '.' + id) return
    const k = key(m),
      i = instances.get(k) || {
        id,
        uuid: m.uuid,
        actionid: m.actionid,
        key: m.key,
        active: true,
        options: {},
      }
    instances.set(k, i)
    if (m.cmd === 'add' || m.cmd === 'paramfromapp') {
      i.options = m.param || {}
      i.active = true
      i.last = null
      paint()
      return
    }
    if (m.cmd === 'setactive') {
      i.active = !!m.active
      i.last = null
      if (!i.active) {
        control.cancel()
        armedUntil = 0
      }
      paint()
      return
    }
    if (!i.active) return
    let dir = 0
    if (knobs.includes(id)) {
      if (m.cmd === 'dialrotate') {
        dir = { left: -1, right: 1 }[m.rotateEvent]
        if (!dir) return
      } else if (m.cmd !== 'dialdown') return
    } else {
      if (m.cmd === 'keydown') {
        if (i.down) return
        i.down = true
        i.fired = true
      } else if (m.cmd === 'keyup') {
        i.down = false
        i.up = Date.now()
        return
      } else if (m.cmd === 'run') {
        if (i.down || (i.fired && Date.now() - i.up < 500)) return
        i.run = Date.now()
      } else return
      if (m.cmd === 'keydown' && Date.now() - i.run < 150) return
    }
    queue = queue
      .then(() => execute(m, id, dir, i.options))
      .catch(() => report(m, 'Action failed · check Herdr, focus and settings'))
    return queue
  }
  return {
    message,
    refresh,
    sync,
    usage,
    poll,
    active: () => [...instances.values()].some((i) => i.active),
  }
}
function start(address = '127.0.0.1', port = '3906') {
  if (!['127.0.0.1', 'localhost', '::1'].includes(address) || !/^\d+$/.test(port))
    throw Error('Invalid Studio endpoint')
  const socket = new WebSocket('ws://127.0.0.1:' + port)
  const p = plugin((data) => {
    if (socket.readyState === 1) socket.send(JSON.stringify(data))
  })
  const timers = []
  socket.on('open', () => {
    socket.send(JSON.stringify({ code: 0, cmd: 'connected', uuid }))
    for (const [fn, ms] of [
      [p.poll, 3500],
      [p.refresh, 3500],
      [p.usage, 60000],
      [p.sync, 180000],
    ]) {
      timers.push(
        setInterval(() => {
          if (p.active()) fn()
        }, ms),
      )
    }
  })
  let lastWake = 0
  socket.on('message', (b) => {
    try {
      const wasActive = p.active()
      p.message(JSON.parse(b))
      if (!wasActive && p.active() && Date.now() - lastWake > 30000) {
        lastWake = Date.now()
        p.refresh()
        p.usage()
        p.sync()
        p.poll()
      }
    } catch {}
  })
  socket.on('error', () => socket.close())
  socket.on('close', () => {
    timers.forEach(clearInterval)
    setTimeout(() => start(address, port), 4000)
  })
}
if (require.main === module) start(...process.argv.slice(2))
module.exports = { plugin }
