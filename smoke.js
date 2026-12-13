// Run the installed plugin against a temporary loopback Studio fixture. Never send a control event.
const { WebSocketServer } = require('ws'),
  { spawn } = require('child_process'),
  assert = require('assert'),
  path = require('path')
const home = require('os').homedir()
const { uuid } = require('./src/catalog')
const folder = path.join(
  home,
  'Library/Application Support/Ulanzi/UlanziDeck/Plugins',
  uuid + '.ulanziPlugin',
)
const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
let child
const results = new Set()
function finish() {
  clearTimeout(timer)
  if (child) child.kill()
  server.clients.forEach((s) => s.terminate())
  server.close()
  console.log('Verified', Array.from(results))
  if (results.size < 8) process.exitCode = 1
}
const timer = setTimeout(finish, 17000)
server.on('listening', () => {
  child = spawn(
    '/Applications/Ulanzi Studio.app/Contents/MacOS/NodeJS/node',
    [folder + '/main.js', '127.0.0.1', server.address().port.toString()],
    { stdio: 'inherit' },
  )
})
server.on('connection', (socket) =>
  socket.on('message', (buffer) => {
    const m = JSON.parse(buffer)
    if (m.cmd === 'connected') {
      assert.equal(m.uuid, uuid)
      results.add('Studio handshake')
      for (const key of ['working', 'codex', 'xt', 'mlserver', 'mlmem', 'mltoday', 'mlreq'])
        socket.send(JSON.stringify({ cmd: 'add', uuid: uuid + '.' + key, key, actionid: key }))
    }
    if (m.cmd === 'state') {
      const s = m.param.statelist[0]
      const svg = Buffer.from(s.data.split(',')[1], 'base64').toString()
      if (svg.includes('>—<')) return
      results.add(s.key)
      if (results.size === 8) finish()
    }
  }),
)
