const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { generate, plugin, profile, studio } = require('./install')
const { uuid, pages } = require('./src/catalog')
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
function upgrade(root = studio) {
  const folder = path.join(root, 'ProfilesV2', profile),
    dir = path.join(root, 'Plugins', plugin)
  const target = path.join(folder, 'manifest.json'),
    meta = read(target)
  assert.equal(meta.Name, 'Herdr D200X')
  assert.equal(meta.Device.Model, 'D200X')
  assert.equal(read(path.join(dir, 'manifest.json')).UUID, uuid)
  const ids = meta.Pages.Pages
  const files = ids.map((id) => {
    assert.match(id, /^[a-f0-9-]{36}$/i)
    return path.join(folder, 'Profiles', id, 'manifest.json')
  })
  const originals = files.map((f) => fs.readFileSync(f, 'utf8'))
  const names = originals.map((x) => JSON.parse(x).Name)
  if (names.includes('Local AI')) return console.log('Local AI already present')
  assert.deepEqual(names, ['Control', 'Automation', 'Monitor'])
  const backup = path.join(root, 'bak', 'Herdr-before-omlx-' + Date.now())
  fs.cpSync(folder, path.join(backup, 'profile'), {
    recursive: true,
    errorOnExist: true,
    force: false,
  })
  fs.cpSync(dir, path.join(backup, 'plugin'), { recursive: true })
  console.log('Backup', backup)
  const source = path.join(__dirname, 'dist', plugin)
  const local = pages.find((p) => p.name === 'Local AI')
  const assets = local.keys.flatMap((k) => ['icons/' + k + '.png', k + '.html'])
  const stage = path.join(backup, 'generated')
  generate(stage, meta.Device, dir)
  const pageId = read(path.join(stage, 'manifest.json')).Pages.Pages.at(-1)
  const page = path.join(stage, 'Profiles', pageId)
  assert.equal(read(path.join(page, 'manifest.json')).Name, 'Local AI')
  for (const file of [...assets, 'omlx.js', 'catalog.js', 'main.js', 'manifest.json']) {
    const dest = path.join(dir, file),
      tmp = dest + '.' + process.pid + '.tmp'
    fs.copyFileSync(path.join(source, file), tmp, fs.constants.COPYFILE_EXCL)
    fs.renameSync(tmp, dest)
  }
  fs.renameSync(page, path.join(folder, 'Profiles', pageId))
  assert.deepEqual(read(target), meta)
  ids.push(pageId)
  const tmp = target + '.' + process.pid + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(meta), { flag: 'wx', mode: 0o600 })
  fs.renameSync(tmp, target)
  assert.deepEqual(read(target), meta)
  files.forEach((f, i) => assert.ok(fs.readFileSync(f, 'utf8') === originals[i]))
  console.log('Local AI added, original page files unchanged')
}
if (require.main === module) upgrade()
module.exports = upgrade
