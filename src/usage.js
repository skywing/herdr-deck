const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { spawn } = require('node:child_process')
const { root } = require('./claude')
const { env } = require('./control')
function json(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, file + '.json'), 'utf8'))
  } catch {
    return null
  }
}
function limits(l, at = Date.now()) {
  const win = (w) =>
    w && Number.isFinite(w.usedPercent ?? w.used_percent)
      ? { used: w.usedPercent ?? w.used_percent, reset: w.resetsAt ?? w.resets_at }
      : null
  return { at, short: win(l?.primary), week: win(l?.secondary) }
}
function codex() {
  return new Promise((resolve) => {
    const child = spawn('codex', ['app-server'], { env, stdio: ['pipe', 'pipe', 'ignore'] })
    const end = (data) => {
      clearTimeout(timer)
      child.kill()
      resolve(data)
    }
    const timer = setTimeout(() => end(null), 12000)
    child.on('error', () => end(null))
    child.stdin.on('error', () => end(null))
    child.on('exit', () => {
      clearTimeout(timer)
      resolve(null)
    })
    const send = (o) => child.stdin.write(JSON.stringify(o) + '\n')
    require('node:readline')
      .createInterface({ input: child.stdout })
      .on('line', (line) => {
        let m
        try {
          m = JSON.parse(line)
        } catch {
          return
        }
        if (m.id === 1) {
          if (m.error) return end(null)
          send({ method: 'initialized' })
          send({ id: 2, method: 'account/rateLimits/read', params: {} })
        }
        if (m.id === 2) {
          const l = m.result?.rateLimitsByLimitId?.codex || m.result?.rateLimits
          end(l ? limits(l) : null)
        }
      })
    send({
      id: 1,
      method: 'initialize',
      params: { clientInfo: { name: 'herdr_deck', title: 'Herdr Deck', version: '1.0.0' } },
    })
  })
}
const day = (t) => new Date(t).toLocaleDateString('sv-SE')
function files(dir, since) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
  return entries.flatMap((e) => {
    const f = path.join(dir, e.name)
    if (e.isDirectory()) return files(f, since)
    return e.isFile() && f.endsWith('.jsonl') && fs.statSync(f).mtimeMs >= since ? [f] : []
  })
}
// Keep only numeric usage and attribution for the last week. Never persist conversation text.
function scan(home = os.homedir(), rates = json('rates') || {}) {
  const days = {},
    seen = new Set(),
    contexts = {}
  let fallback
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  since.setDate(since.getDate() - 6)
  for (let i = 0; i < 7; i++) {
    const d = new Date(since)
    d.setDate(d.getDate() + i)
    days[day(d)] = { ct: 0, xt: 0, cost: 0, missing: false }
  }
  for (const [type, dir] of [
    ['ct', '.claude/projects'],
    ['xt', '.codex/sessions'],
    ['xt', '.codex/archived_sessions'],
  ]) {
    for (const f of files(path.join(home, dir), +since)) {
      let cwd, model, session
      for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
        if (!/"(usage|token_count|turn_context|session_meta)"/.test(line)) continue
        let d
        try {
          d = JSON.parse(line)
        } catch {
          continue
        }
        const p = d.payload
        if (d.type === 'session_meta') {
          cwd = p.cwd
          session = p.id
          continue
        }
        if (d.type === 'turn_context') {
          model = p.model
          continue
        }
        const at = Date.parse(d.timestamp)
        if (!(at >= since)) continue
        const bucket = days[day(at)]
        if (!bucket) continue
        let input, output, cache, write, total, id
        if (type === 'ct') {
          const m = d.message,
            u = m?.usage
          if (!u || !m.id || m.model === '<synthetic>') continue
          id = m.id
          model = m.model
          input = u.input_tokens
          output = u.output_tokens
          cache = u.cache_read_input_tokens || 0
          write = u.cache_creation_input_tokens || 0
          total = input + output + cache + write
        } else {
          if (p?.type !== 'token_count') continue
          if (
            p.rate_limits?.primary &&
            (!p.rate_limits.limit_id || p.rate_limits.limit_id === 'codex') &&
            at > (fallback?.at || 0)
          )
            fallback = limits(p.rate_limits, at)
          const u = p.info?.last_token_usage
          if (!u) continue
          cache = u.cached_input_tokens || 0
          write = u.cache_write_input_tokens || 0
          input = Math.max(0, u.input_tokens - cache - write)
          output = u.output_tokens
          total = u.total_tokens
          id = (session || f) + '/' + (p.info.total_token_usage?.total_tokens ?? at)
          if (cwd && p.info.model_context_window && at > (contexts[cwd]?.at || 0))
            contexts[cwd] = { at, value: Math.round((total * 100) / p.info.model_context_window) }
        }
        if (seen.has(id) || !Number.isFinite(total)) continue
        seen.add(id)
        bucket[type] += total
        const r = rates[model]
        if (Array.isArray(r) && r.length === 4 && r.every(Number.isFinite))
          bucket.cost += (input * r[0] + output * r[1] + cache * r[2] + write * r[3]) / 1e6
        else if (total) bucket.missing = true
      }
    }
  }
  return { days, contexts, fallback }
}
function quota(data, k, now = Date.now()) {
  const w = data?.[k],
    minutes = Math.ceil((w?.reset * 1000 - now) / 60000)
  if (!w || !(minutes > 0) || !Number.isFinite(w.used)) return ['—', 'No data']
  if (now - data.at > 900000) return ['—', 'Stale']
  const left = Math.max(0, Math.min(100, Math.round(100 - w.used)))
  const time =
    minutes >= 1440
      ? Math.floor(minutes / 1440) + 'd ' + Math.floor((minutes % 1440) / 60) + 'h'
      : Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
  return [left + '%', time, left]
}
const compact = (n) =>
  n == null
    ? '—'
    : Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 3 }).format(n)
function metrics(stats, live, current, cwd) {
  const claude = json('claude'),
    cod = live?.at > (stats?.fallback?.at || 0) ? live : stats?.fallback
  const today = stats?.days[day(Date.now())]
  const result = {}
  for (const [name, data] of Object.entries({ claude, codex: cod })) {
    result[name] = result[name + '5'] = quota(data, 'short')
    result[name + '7'] = quota(data, 'week')
  }
  const cc = /^t[a-z0-9]+$/i.test(current?.terminal) && json('claude-' + current.terminal)
  const cx = stats?.contexts[cwd]
  let value,
    source = 'No data'
  if (/^claude/i.test(current?.app) && cc?.at > Date.now() - 900000) {
    value = cc.context
    source = 'Used'
  }
  if (/^codex/i.test(current?.app) && cx?.at > Date.now() - 900000) {
    value = cx.value
    source = 'Est. folder'
  }
  result.context = [value == null ? '—' : value + '%', source]
  for (const k of ['ct', 'xt']) result[k] = [compact(today?.[k]), 'tokens']
  result.cost = [
    !today || today.missing ? '—' : '$' + today.cost.toFixed(2),
    today?.missing ? 'Set rates' : 'today',
  ]
  return result
}
module.exports = { scan, metrics, quota, codex, limits, compact }
if (require('node:worker_threads').workerData === 'scan')
  require('node:worker_threads').parentPort.postMessage(scan())
