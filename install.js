const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { randomUUID } = require('crypto')
const { uuid, pages, items, knobs } = require('./src/catalog')
const home = os.homedir()
const studio = path.join(home, 'Library/Application Support/Ulanzi/UlanziDeck')
const plugin = uuid + '.ulanziPlugin',
  profile = '8a757f24-1157-40a2-8279-6c2587779b62.ulanziProfile'
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const write = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2), { mode: 0o600, flag: 'wx' })
function monitor() {
  return {
    Action: 'com.ulanzi.ulanzideck.smallwindow.window',
    ActionID: randomUUID(),
    ActionParam: { SmallViewMode: 0 },
    LinkedTitle: true,
    Name: 'Background setting',
    Plugin: {},
    ViewParam: [{ Icon: '' }],
  }
}
function generate(folder, device, pluginDir) {
  const ids = pages.map(() => randomUUID())
  fs.mkdirSync(folder, { recursive: true })
  write(path.join(folder, 'manifest.json'), {
    Device: device,
    Icon: 'Herdr.png',
    Name: 'Herdr D200X',
    Pages: { Current: ids[0], Pages: ids },
    Version: '2.0',
  })
  fs.copyFileSync(path.join(pluginDir, 'icons/panes.png'), path.join(folder, 'Herdr.png'))
  function action(id) {
    const nav = ['prev', 'next'].includes(id)
    const info = nav
      ? { Name: 'Pages', UUID: 'com.ulanzi.deck.page', Version: '1.0' }
      : { Name: 'Herdr Deck', UUID: uuid, Version: '1.0.0' }
    return {
      Action: (nav ? 'com.ulanzi.ulanzideck.page' : uuid) + '.' + id,
      ActionID: randomUUID(),
      ActionParam: {},
      LinkedTitle: true,
      Name: items[id].name,
      Plugin: info,
      State: 0,
      ViewParam: [
        { Icon: path.join(pluginDir, 'icons', id + '.png'), IconRel: '', Name: items[id].name },
      ],
    }
  }
  pages.forEach(({ name, keys }, i) => {
    const dir = path.join(folder, 'Profiles', ids[i])
    fs.mkdirSync(path.join(dir, 'Images'), { recursive: true })
    const keypad = { '0_3': action('prev'), '1_3': action('next'), '3_2': monitor() },
      enc = {}
    keys.forEach((k, j) => (keypad[(j % 5) + '_' + Math.floor(j / 5)] = action(k)))
    knobs.forEach((k, j) => (enc[j + 2 + '_3'] = action(k)))
    write(path.join(dir, 'manifest.json'), {
      Name: name,
      Icon: '',
      Controllers: [
        { Type: 'Encoder', Actions: enc },
        { Type: 'Keypad', Actions: keypad },
      ],
    })
  })
}
function enableClaude(dir) {
  const file = path.join(home, '.claude/settings.json'),
    config = load(file)
  const quote = (value) => "'" + value.replaceAll("'", "'\\''") + "'"
  const cmd = [process.execPath, path.join(dir, 'claude.js')].map(quote).join(' ')
  if (config.statusLine?.command === cmd) return
  if (config.statusLine) throw Error('Existing Claude status line preserved')
  const backup = file + '.before-herdr-' + Date.now()
  fs.copyFileSync(file, backup, fs.constants.COPYFILE_EXCL)
  fs.chmodSync(backup, 0o600)
  config.statusLine = { type: 'command', command: cmd }
  const temp = file + '.herdr-' + randomUUID()
  write(temp, config)
  fs.renameSync(temp, file)
  console.log('Claude settings backup', backup)
}
function install() {
  const profiles = path.join(studio, 'ProfilesV2'),
    dir = path.join(studio, 'Plugins', plugin),
    dst = path.join(profiles, profile)
  const source = path.join(__dirname, 'dist', plugin)
  const devices = fs
    .readdirSync(profiles)
    .filter((x) => x.endsWith('.ulanziProfile'))
    .map((x) => load(path.join(profiles, x, 'manifest.json')).Device)
    .filter((x) => x?.Model === 'D200X')
  if (new Set(devices.map((x) => x.UUID)).size !== 1) throw Error('Expected one D200X device')
  if (fs.existsSync(dir) || fs.existsSync(dst))
    throw Error('Herdr already installed. Existing files preserved.')
  fs.cpSync(source, dir, { recursive: true, errorOnExist: true, force: false })
  generate(dst, devices[0], dir)
  console.log('Installed', dir, dst)
  if (process.argv.includes('--claude')) enableClaude(dir)
}
module.exports = { generate, plugin, profile, monitor, studio }
if (require.main === module) install()
