const fs = require('node:fs'),
  path = require('node:path')
const root = path.join(require('node:os').homedir(), '.config/herdr-deck')
function snapshot(data) {
  const win = (w) =>
    w && Number.isFinite(w.used_percentage) ? { used: w.used_percentage, reset: w.resets_at } : null
  return {
    at: Date.now(),
    short: win(data.rate_limits?.five_hour),
    week: win(data.rate_limits?.seven_day),
    context: data.context_window?.used_percentage,
  }
}
if (require.main === module) {
  const data = snapshot(JSON.parse(fs.readFileSync(0, 'utf8')))
  fs.mkdirSync(root, { recursive: true, mode: 0o700 })
  const save = (name) => {
    const file = path.join(root, name + '.json'),
      tmp = file + '.' + process.pid
    fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 })
    fs.renameSync(tmp, file)
  }
  if (data.short || data.week) save('claude')
  const id = process.env.HC_TERMINAL_ID
  if (/^t[a-z0-9]+$/i.test(id)) save('claude-' + id)
  const label = (w) => (w ? Math.round(100 - w.used) + '%' : '—')
  console.log(
    'Claude  5h ' +
      label(data.short) +
      ' left  ·  7d ' +
      label(data.week) +
      ' left  ·  context ' +
      (data.context ?? '—') +
      '%',
  )
}
module.exports = { snapshot, root }
