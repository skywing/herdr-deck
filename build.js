const fs = require('fs'),
  path = require('path'),
  sharp = require('sharp'),
  lucide = require('lucide')
const { uuid, pages, knobs, items, prompts, commands } = require('./src/catalog')
const { svg } = require('./src/display')
const dir = 'dist/' + uuid + '.ulanziPlugin'
const json = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 2))
async function build() {
  fs.mkdirSync(dir + '/icons', { recursive: true })
  for (const f of fs.readdirSync('src').filter((x) => x.endsWith('.js')))
    fs.copyFileSync('src/' + f, dir + '/' + f)
  fs.cpSync('node_modules/ws', dir + '/node_modules/ws', { recursive: true })
  fs.copyFileSync('LICENSE', dir + '/LICENSE')
  fs.copyFileSync('node_modules/lucide/LICENSE', dir + '/Lucide-LICENSE')
  const actions = [],
    icons = {}
  for (const [id, { name, icon }] of Object.entries(items)) {
    const tags = lucide[icon]
      .map(
        ([tag, attrs]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(attrs)
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          '/>',
      )
      .join('')
    const file = 'icons/' + id + '.png',
      image = svg(id, tags)
    icons[id] = tags
    await sharp(Buffer.from(image))
      .png()
      .toFile(dir + '/' + file)
    if (['prev', 'next'].includes(id)) continue
    const dial = knobs.includes(id),
      uid = uuid + '.' + id
    const field = prompts[id] ? 'prompt' : commands[id] ? 'argv' : ''
    const help =
      field === 'argv'
        ? 'Program and arguments as a JSON array. Runs in a new pane in the active project. Only enter trusted commands.'
        : field
          ? 'Send this prompt to the focused idle Claude or Codex.'
          : {
              panes: 'Turn to cycle terminal panes. Press to zoom or restore.',
              tabs: 'Turn to switch tabs. Press for a new tab.',
              spaces: 'Turn to switch spaces. Press for the universal picker.',
              close: 'Press twice within three seconds to end this pane and its terminal.',
              context: 'Claude status line or estimated Codex context for the active folder.',
              cost: 'Configure per-model USD rates in ~/.config/herdr-deck/rates.json.',
            }[id] || 'Herdr for macOS · ' + name
    const conf = {
      name,
      uuid: uid,
      field,
      help,
      value: prompts[id] || JSON.stringify(commands[id]) || '',
    }
    fs.writeFileSync(
      dir + '/' + id + '.html',
      fs.readFileSync('src/inspector.html', 'utf8').replace('__CONFIG__', JSON.stringify(conf)),
    )
    const action = {
      Name: name,
      Icon: file,
      PropertyInspectorPath: id + '.html',
      UUID: uid,
      Tooltip: help,
      Controllers: [dial ? 'Encoder' : 'Keypad'],
      DisableAutomaticStates: true,
      States: [{ Name: name, Image: file }],
    }
    if (dial) {
      action.Encoder = { layout: id + '.json' }
      json(dir + '/' + id + '.json', {
        id: 'herdr-' + id,
        items: [
          {
            type: 'pixmap',
            key: 'icon',
            background: 'transparent',
            enabled: true,
            rect: [0, 7, 126, 126],
            zOrder: 0,
            value: file,
          },
        ],
      })
    }
    actions.push(action)
  }
  json(dir + '/manifest.json', {
    Author: 'Skywing',
    Name: 'Herdr Deck',
    Description: 'Herdr App + Core controls and local coding assistant metrics for D200X',
    Category: 'Herdr',
    Icon: 'icons/panes.png',
    CategoryIcon: 'icons/panes.png',
    Version: '1.0.0',
    UUID: uuid,
    Type: 'JavaScript',
    CodePath: 'main.js',
    Software: { MinVersion: '3.0.1' },
    OS: [{ Platform: 'mac', MinimumVersion: '13.0' }],
    Actions: actions,
  })
  const preview = fs
    .readFileSync('preview.html', 'utf8')
    .replace('__CATALOG__', JSON.stringify({ pages, knobs, items, icons, prompts, commands }))
    .replace('__RENDER__', require('./src/display').svg.toString())
  fs.writeFileSync('herdr-deck.html', preview)
  console.log(actions.length + ' actions built')
}
build().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
