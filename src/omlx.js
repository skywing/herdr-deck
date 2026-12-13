const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const http = require('node:http')
const { execFile } = require('node:child_process')
const { items, pages } = require('./catalog')
const localKeys = pages.find((p) => p.name === 'Local AI').keys
const endpoints = ['/admin/api/stats', '/admin/api/usage?range=today']
function settings() {
  const { server, auth } = JSON.parse(
    fs.readFileSync(path.join(os.homedir(), '.omlx', 'settings.json'), 'utf8'),
  )
  const port = server.port
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Setup')
  return { port, key: auth.api_key }
}
function get({ port, key }, index) {
  if (!endpoints[index] || typeof key !== 'string' || !key) return Promise.reject(Error('Key'))
  return new Promise((resolve, reject) => {
    // Direct loopback request. No redirects, URL credentials, proxy or body logging.
    const req = http.get(
      {
        host: '127.0.0.1',
        port,
        path: endpoints[index],
        agent: false,
        headers: { Authorization: 'Bearer ' + key },
      },
      (res) => {
        res.on('error', () => reject(Error('Offline')))
        if (res.statusCode !== 200) {
          res.resume()
          return reject(Error([401, 403].includes(res.statusCode) ? 'Key' : 'API'))
        }
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          body += chunk
          if (body.length > 4194304) req.destroy(Error('Size'))
        })
        res.on('end', () => {
          try {
            resolve(JSON.parse(body))
          } catch {
            reject(Error('API'))
          }
        })
      },
    )
    const timeout = setTimeout(() => req.destroy(Error('Timeout')), 3000)
    req.on('close', () => clearTimeout(timeout))
    req.on('error', () => reject(Error('Offline')))
  })
}
const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US') : '—')
const tiny = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString('en-US', { notation: 'compact', maximumSignificantDigits: 3 })
    : '—'
const gib = (n) => (Number.isFinite(n) ? (n / 1073741824).toFixed(1) : '—')
function empty(reason = 'Checking') {
  const values = Object.fromEntries(
    localKeys.filter((k) => k !== 'mlweb').map((k) => [k, ['—', reason]]),
  )
  return { values, details: {} }
}
function summarize(stats, usage) {
  const a = stats.active_models
  if (!Array.isArray(a?.models)) return empty('API')
  const { values: v, details: d } = empty('No data')
  const models = a.models.filter((m) => !m.is_loading)
  const names = models
    .map((m) => m.id)
    .join(', ')
    .slice(0, 200)
  v.mlserver = ['Online', 'Refresh']
  d.mlserver =
    'oMLX online · ' +
    fmt(stats.total_requests) +
    ' requests · ' +
    fmt(Math.floor(stats.uptime_seconds / 60)) +
    ' min uptime'
  v.mlspeed = [
    stats.avg_generation_tps > 0 ? stats.avg_generation_tps.toFixed(1) : '—',
    'Avg tok/s',
  ]
  d.mlspeed =
    'Generation ' + v.mlspeed[0] + ' · Prefill ' + fmt(stats.avg_prefill_tps) + ' tokens/s average'
  v.mlmem = [gib(a.model_memory_used), 'GiB used']
  d.mlmem =
    'Models · ' + gib(a.model_memory_used) + ' GiB used · ' + gib(a.model_memory_max) + ' GiB limit'
  const pct = stats.cache_efficiency
  if (Number.isFinite(pct))
    v.mlcache = [Math.round(pct) + '%', 'Session', Math.min(100, Math.max(0, pct))]
  d.mlcache =
    fmt(stats.total_cached_tokens) +
    ' cached / ' +
    fmt(stats.total_prompt_tokens) +
    ' prompt tokens'
  v.mlreq = [a.total_active_requests ?? '—', fmt(a.total_waiting_requests) + ' queued']
  d.mlreq = fmt(a.total_active_requests) + ' active · ' + fmt(a.total_waiting_requests) + ' queued'
  v.mlloaded = [models.length, 'models']
  d.mlloaded = names || 'No models loaded'
  for (const [id, pattern] of [
    ['mldeep', /deepseek.*flash/i],
    ['mlflash', /qwen.*flash/i],
    ['mlqwen', /qwen4-35b/i],
  ]) {
    const m = a.models.find((x) => pattern.test(x.id))
    v[id] = m
      ? [m.is_loading ? 'Loading' : 'Loaded', fmt(m.active_requests) + ' active']
      : ['Off', 'Not loaded']
    d[id] = m
      ? String(m.id).slice(0, 120) +
        ' · ' +
        gib(m.actual_size ?? m.estimated_size) +
        ' GiB · ' +
        fmt(m.waiting_requests) +
        ' queued'
      : items[id].name + ' is not loaded'
  }
  if (usage?.enabled && usage.available) {
    for (const [id, k] of [
      ['mlin', 'prompt_tokens'],
      ['mlout', 'completion_tokens'],
      ['mltoday', 'total_tokens'],
    ]) {
      const n = usage.totals?.[k]
      v[id] = [tiny(n), 'Today']
      d[id] =
        items[id].name +
        ' · ' +
        fmt(n) +
        ' tokens today · ' +
        fmt(usage.totals?.requests) +
        ' requests'
    }
  }
  return { values: v, details: d }
}
function reader(config = settings, request = get) {
  let last = 0,
    usage,
    port
  return async (force = false) => {
    try {
      const cfg = config()
      if (force || port !== cfg.port || Date.now() - last > 30000) {
        port = cfg.port
        last = Date.now()
        usage = await request(cfg, 1).catch(() => null)
      }
      return summarize(await request(cfg, 0), usage)
    } catch (e) {
      return empty(['Key', 'Offline', 'API'].includes(e.message) ? e.message : 'Setup')
    }
  }
}
function dashboard() {
  const { port } = settings()
  return new Promise((resolve, reject) =>
    execFile('/usr/bin/open', ['http://127.0.0.1:' + port + '/admin'], (err) =>
      err ? reject(err) : resolve(),
    ),
  )
}
module.exports = { reader, empty, localKeys, dashboard, summarize }
