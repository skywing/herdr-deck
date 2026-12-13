const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { profile, studio, monitor } = require('./install')
function update(folder) {
  const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
  const meta = read(path.join(folder, 'manifest.json'))
  assert.equal(meta.Name, 'Herdr D200X')
  assert.equal(meta.Device.Model, 'D200X')
  assert.ok([3, 4].includes(meta.Pages.Pages.length))
  const changes = []
  for (const id of meta.Pages.Pages) {
    assert.match(id, /^[a-f0-9-]{36}$/i)
    const file = path.join(folder, 'Profiles', id, 'manifest.json')
    const original = fs.readFileSync(file, 'utf8'),
      page = JSON.parse(original)
    const keys = page.Controllers.find((c) => c.Type === 'Keypad').Actions
    const existing = keys['3_2'],
      widget = monitor()
    if (existing?.Action === widget.Action && existing.ActionParam?.SmallViewMode === 0) continue
    if (existing) throw Error('Wide slot already configured on ' + page.Name)
    keys['3_2'] = widget
    changes.push({ file, original, page })
  }
  if (!changes.length) return
  const backup = path.join(
    path.dirname(path.dirname(folder)),
    'bak',
    'Herdr-before-monitor-' + Date.now(),
  )
  fs.cpSync(folder, backup, { recursive: true, force: false, errorOnExist: true })
  console.log('Backup', backup)
  for (const { file, original, page } of changes) {
    const temp = file + '.' + process.pid + '.tmp'
    assert.ok(fs.readFileSync(file, 'utf8') === original, 'Studio changed this page during update')
    fs.writeFileSync(temp, JSON.stringify(page), { flag: 'wx', mode: 0o600 })
    fs.renameSync(temp, file)
    const saved = read(file),
      keys = saved.Controllers.find((c) => c.Type === 'Keypad').Actions
    assert.equal(keys['3_2'].ActionParam.SmallViewMode, 0)
    delete keys['3_2']
    assert.deepEqual(saved, JSON.parse(original))
    console.log(page.Name, 'verified')
  }
}
if (require.main === module) update(path.join(studio, 'ProfilesV2', profile))
module.exports = update
