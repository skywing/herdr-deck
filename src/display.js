const { items, colors } = require('./catalog')
const esc = (x) =>
  String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function svg(id, icon, data) {
  const item = items[id],
    accent = item.color
  const [value, detail, pct] = data || []
  const ink = pct == null ? accent : pct < 20 ? colors.r : pct <= 50 ? colors.y : colors.g
  const text = (y, size, c, s) =>
    '<text x="72" y="' +
    y +
    '" font-size="' +
    size +
    '" fill="' +
    c +
    '" font-weight="600" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif">' +
    esc(s) +
    '</text>'
  const bar = (w, c) => '<rect x="16" y="88" width="' + w + '" height="7" rx="3" fill="' + c + '"/>'
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" rx="19" fill="#10151f"/><rect x="2" y="2" width="140" height="140" rx="18" fill="none" stroke="#253043" stroke-width="3"/>' +
    (data
      ? text(30, 20, accent, item.name) +
        text(76, Math.min(40, Math.floor(199 / String(value).length)), ink, value) +
        bar(112, '#293548') +
        (pct ? bar(1.12 * pct, ink) : '') +
        text(124, 19, '#e4edf9', detail)
      : '<g transform="translate(41 22) scale(2.58)" fill="none" stroke="' +
        accent +
        '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
        icon +
        '</g>' +
        text(119, Math.min(23, Math.floor(212 / item.name.length)), '#edf4ff', item.name)) +
    '</svg>'
  )
}
module.exports = { svg }
