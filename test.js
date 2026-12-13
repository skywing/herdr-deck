const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path')
const { pages, knobs, uuid } = require('./src/catalog')
const { controller } = require('./src/control')
const { generate, plugin } = require('./install')
const { quota, scan } = require('./src/usage')
const { execFileSync } = require('child_process')
const tmp = () => fs.mkdtempSync(path.join(require('os').tmpdir(), 'herdr-test-'))
function fake() {
  const terminals = [1, 2, 3].map((i) => ({
    pane: 'p' + i,
    terminal: 't' + i,
    status: 'idle',
    app: 'codex',
  }))
  const state = { focused_pane: 'p1' },
    calls = []
  const control = controller(async (...a) => {
    if (a[1] === 'ls') return { spaces: [{ active: true, tabs: [{ active: true, terminals }] }] }
    if (a[1] === 'status') return state
    calls.push(a)
  })
  return { control, state, calls, terminals }
}
test('four pages, 52 assignments and native monitor, navigation keys and identical encoders', () => {
  const f = tmp(),
    p = path.resolve('dist', plugin)
  generate(f, { Model: 'D200X', UUID: 'test' }, p)
  const manifest = require(p + '/manifest.json')
  const ids = require(f + '/manifest.json').Pages.Pages
  assert.equal(ids.length, 4)
  ids.forEach((id, i) => {
    const [e, k] = require(f + '/Profiles/' + id + '/manifest.json').Controllers
    assert.deepEqual(
      Object.values(e.Actions).map((a) => a.Action),
      knobs.map((k) => uuid + '.' + k),
    )
    assert.equal(Object.keys(k.Actions).length, 16)
    assert.equal(pages[i].keys.length, 13)
    assert.equal(k.Actions['3_2'].Action, 'com.ulanzi.ulanzideck.smallwindow.window')
    assert.equal(k.Actions['3_2'].ActionParam.SmallViewMode, 0)
    pages[i].keys.forEach((key, j) => {
      const a = k.Actions[(j % 5) + '_' + Math.floor(j / 5)]
      assert.equal(a.Action, uuid + '.' + key)
      assert.ok(manifest.Actions.some((x) => x.UUID === a.Action))
      assert.ok(fs.existsSync(a.ViewParam[0].Icon))
    })
  })
})
test('all knob directions and presses', async () => {
  const { control, calls } = fake()
  for (const k of knobs) for (const dir of [-1, 1, 0]) await control.perform(k, dir)
  assert.deepEqual(
    calls.map((c) => c[2]),
    [
      'pane.focus',
      'pane.focus',
      'pane.zoom',
      'tab.prev',
      'tab.next',
      'tab.new',
      'space.prev',
      'space.next',
      'mod.open',
    ],
  )
  assert.deepEqual(
    calls.slice(0, 2).map((c) => JSON.parse(c[3]).pane),
    ['p3', 'p2'],
  )
})
test('close never follows a focus change or duplicate event', async () => {
  const { control, state, calls } = fake()
  await control.perform('close')
  state.focused_pane = 'p2'
  await control.perform('close')
  await control.perform('close')
  assert.equal(calls.length, 0)
  await new Promise((r) => setTimeout(r, 300))
  await control.perform('close')
  assert.deepEqual(calls, [['herdr-app', 'do', 'pane.close', '{"pane":"p2"}']])
})
test('skip busy agents, cycle by status, use only conditional send', async () => {
  const { control, terminals, calls } = fake()
  terminals[0].status = 'blocked'
  await control.perform('review')
  assert.equal(calls.length, 0)
  await control.perform('idle')
  assert.equal(JSON.parse(calls[0][3]).terminal, 't2')
  terminals[0].status = 'idle'
  await control.perform('review')
  assert.deepEqual(calls[1].slice(0, 6), ['hc', 'send', '--if', 'idle', '--', 't1'])
})
test('Studio event sequence invokes just once per press', async () => {
  const { control, calls } = fake(),
    out = []
  const p = require('./src/main').plugin((m) => out.push(m), control)
  for (const cmd of ['add', 'keydown', 'keyup', 'run'])
    await p.message({ uuid: uuid + '.tab', actionid: 'a', key: '0', cmd })
  for (const cmd of ['add', 'dialrotate', 'dialdown', 'dialup'])
    await p.message({ uuid: uuid + '.spaces', actionid: 'b', key: '2', cmd, rotateEvent: 'left' })
  assert.deepEqual(
    calls.map((c) => c[2]),
    ['tab.new', 'space.prev', 'mod.open'],
  )
})
test('Claude saves numeric telemetry only, stale windows hidden', () => {
  const HOME = tmp()
  execFileSync(process.execPath, ['src/claude.js'], {
    env: { HOME, HC_TERMINAL_ID: 't4' },
    input: JSON.stringify({
      secret: 'ignored',
      rate_limits: { five_hour: { used_percentage: 21, resets_at: Date.now() / 1000 + 700 } },
    }),
  })
  const d = require(HOME + '/.config/herdr-deck/claude-t4.json')
  assert.equal(d.secret, undefined)
  assert.equal(quota(d, 'short')[0], '79%')
  assert.equal(quota(d, 'short', Date.now() + 1000000)[0], '—')
})
test('local transcript aggregation deduplicates usage', () => {
  const h = tmp(),
    dir = h + '/.claude/projects'
  fs.mkdirSync(dir, { recursive: true })
  const l = JSON.stringify({
    timestamp: new Date(),
    message: {
      id: 'm',
      model: 'demo',
      usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 2 },
    },
  })
  fs.writeFileSync(dir + '/test.jsonl', l + '\n' + l)
  const d = Object.values(scan(h, { demo: [1, 2, 1, 1] }).days).at(-1)
  assert.equal(d.ct, 17)
  assert.equal(d.cost, 22 / 1e6)
})
test('preview opens three pages and every button works', () => {
  const el = () => ({
    children: [],
    append(...a) {
      this.children.push(...a)
    },
    appendChild(a) {
      this.append(a)
      return a
    },
    replaceChildren() {
      this.children = []
    },
    setAttribute() {},
  })
  const nodes = { section: el(), aside: el(), output: el(), nav: el() },
    document = { querySelector: (k) => nodes[k], createElement: el }
  new Function(
    'document',
    fs.readFileSync('herdr-deck.html', 'utf8').split('<script>')[1].split('</script>')[0],
  )(document)
  assert.equal(nodes.nav.children.length, 4)
  for (const b of nodes.nav.children) {
    b.onclick()
    assert.equal(nodes.section.children.length, 14)
    assert.equal(nodes.section.children[13].className, 'system')
    for (const key of nodes.section.children.slice(0, 13)) key.onclick()
  }
})
test('oMLX read-only stats, missing history and sanitized errors', async () => {
  const { reader } = require('./src/omlx')
  const stats = {
    active_models: {
      models: [{ id: 'Qwen4-35B', active_requests: 1 }],
      model_memory_used: 2 ** 30,
    },
    avg_generation_tps: 41.27,
    cache_efficiency: 80,
  }
  const cfg = () => ({ key: 'example-private-key', port: 14334 })
  const read = reader(cfg, async (c, i) => (i ? null : stats))
  const { values } = await read()
  assert.equal(values.mlmem[0], '1.0')
  assert.equal(values.mlqwen[0], 'Loaded')
  assert.equal(values.mlspeed[0], '41.3')
  assert.equal(values.mltoday[0], '—')
  for (const reason of ['Key', 'Offline', 'example-private-key']) {
    const response = await reader(cfg, async () => {
      throw Error(reason)
    })()
    assert.equal(response.values.mlserver[1], reason === 'example-private-key' ? 'Setup' : reason)
    assert.ok(!JSON.stringify(response).includes('example-private-key'))
  }
})
test('poll Local AI only when displayed and never route its keys to Herdr', async () => {
  let count = 0
  const output = [],
    { control, calls } = fake()
  const p = require('./src/main').plugin(
    (m) => output.push(m),
    control,
    async () => {
      count++
      return { values: { mltoday: ['125K', 'Today'] }, details: { mltoday: '125000 tokens today' } }
    },
  )
  const m = { uuid: uuid + '.mltoday', key: '0', actionid: 'x' }
  await p.poll()
  assert.equal(count, 0)
  p.message({ ...m, cmd: 'add' })
  await p.poll()
  assert.equal(count, 1)
  await p.message({ ...m, cmd: 'run' })
  assert.equal(output.at(-1).msg, '125000 tokens today')
  p.message({ ...m, cmd: 'setactive', active: false })
  await p.poll()
  assert.equal(count, 2)
  assert.equal(calls.length, 0)
})
test('append once without replacing custom settings', () => {
  const root = tmp(),
    { profile } = require('./install'),
    dir = path.join(root, 'Plugins', plugin),
    folder = path.join(root, 'ProfilesV2', profile)
  fs.cpSync(path.resolve('dist', plugin), dir, { recursive: true })
  generate(folder, { Model: 'D200X', UUID: 'test' }, dir)
  const file = folder + '/manifest.json',
    meta = JSON.parse(fs.readFileSync(file))
  meta.Pages.Pages.pop()
  fs.writeFileSync(file, JSON.stringify(meta))
  const update = require('./update-omlx')
  update(root)
  update(root)
  const after = JSON.parse(fs.readFileSync(file))
  assert.deepEqual(after.Pages.Pages.slice(0, 3), meta.Pages.Pages)
  assert.equal(after.Pages.Pages.length, 4)
})

test('fresh install with Claude uses the current Node executable and preserves settings', () => {
  const HOME = path.join(tmp(), "Tester's Mac")
  const base = path.join(HOME, 'Library/Application Support/Ulanzi/UlanziDeck')
  const existing = path.join(base, 'ProfilesV2', 'example.ulanziProfile')
  fs.mkdirSync(existing, { recursive: true })
  fs.writeFileSync(
    path.join(existing, 'manifest.json'),
    JSON.stringify({ Device: { Model: 'D200X', UUID: 'fixture' } }),
  )
  const config = path.join(HOME, '.claude')
  fs.mkdirSync(config)
  fs.writeFileSync(path.join(config, 'settings.json'), '{"theme":"dark"}')
  execFileSync(process.execPath, ['install.js', '--claude'], { env: { HOME } })
  const saved = JSON.parse(fs.readFileSync(path.join(config, 'settings.json')))
  assert.equal(saved.theme, 'dark')
  assert.ok(saved.statusLine.command.includes(process.execPath))
  const result = execFileSync('/bin/sh', ['-c', saved.statusLine.command], {
    env: { HOME },
    input: '{}',
  })
  assert.match(result.toString(), /Claude/)
  const backup = fs.readdirSync(config).find((f) => f.includes('before-herdr'))
  assert.equal(fs.readFileSync(path.join(config, backup), 'utf8'), '{"theme":"dark"}')
})
