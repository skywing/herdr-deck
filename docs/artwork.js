// Reuse built key art and the live SVG renderer with synthetic readings only.
const sharp = require('sharp')
const { pages, uuid } = require('../src/catalog')
const { svg } = require('../src/display')
const demo = {
  claude: ['62%', '1h 24m', 62],
  codex: ['34%', '42m', 34],
  blocked: [2, 'agents'],
  done: [3, 'agents'],
}
const text = (x, y, size, label, color = '#dae6f5') =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="Helvetica Neue, Arial" font-size="${size}" fill="${color}" font-weight="600">${label}</text>`
const panel = (x, y, w, h, r, color) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`
async function render() {
  let bg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="856" height="658">' +
    panel(0, 0, 856, 658, 32, '#202731') +
    panel(514, 356, 302, 144, 19, '#10151f')
  ;['CPU', 'RAM', 'GPU'].forEach((s, i) => {
    const x = 572 + i * 93,
      n = [24, 68, 12][i]
    bg +=
      text(x, 405, 18, s, '#aebdd3') +
      text(x, 448, 31, n + '%') +
      panel(x - 32, 467, 64, 6, 3, '#293548') +
      panel(x - 32, 467, n * 0.64, 6, 3, ['#68caff', '#c7a1ff', '#62e4ae'][i])
  })
  ;['‹', '›'].forEach((s, i) => {
    const x = 112 + i * 130
    bg += panel(x - 49, 543, 98, 58, 14, '#0e131a') + text(x, 584, 40, s)
  })
  ;['Panes', 'Tabs', 'Spaces'].forEach((s, i) => {
    const x = 428 + i * 158
    bg +=
      `<circle cx="${x}" cy="572" r="54" stroke="#596679" stroke-width="3" fill="#10151f"/>` +
      panel(x - 2, 525, 4, 12, 2, '#62e4ae') +
      text(x, 580, 22, s)
  })
  const keys = pages[0].keys.map((id, j) => ({
    input: demo[id]
      ? Buffer.from(svg(id, '', demo[id]))
      : 'dist/' + uuid + '.ulanziPlugin/icons/' + id + '.png',
    left: 40 + (j % 5) * 158,
    top: 40 + Math.floor(j / 5) * 158,
  }))
  await sharp(Buffer.from(bg + '</svg>'))
    .composite(keys)
    .png()
    .toFile('docs/control.png')
}
render().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
