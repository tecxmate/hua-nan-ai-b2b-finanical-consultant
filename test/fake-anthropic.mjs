// A scriptable stand-in for api.anthropic.com, for test/e2e.mjs. Not a unit test (no .test. in the name).
//   POST /__script  [{content, stop_reason} | {status, body} | {hang_ms} , …]  queue the next responses
//   GET  /__log     every /v1/messages request body received since the last /__reset
//   POST /__reset   clear queue and log
// An empty queue answers with a plain text reply, so a turn always ends.
import http from 'node:http'

export function startFake(port = 9913) {
  let queue = [], log = []
  const server = http.createServer((req, res) => {
    let b = ''
    req.on('data', c => (b += c))
    req.on('end', () => {
      const send = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)) }
      if (req.url === '/__script') { queue.push(...JSON.parse(b)); return send(200, { queued: queue.length }) }
      if (req.url === '/__log') return send(200, log)
      if (req.url === '/__reset') { queue = []; log = []; return send(200, {}) }
      let j = {}
      try { j = JSON.parse(b) } catch {}
      log.push({ url: req.url, headers: { beta: req.headers['anthropic-beta'] }, body: j })
      const next = queue.shift() ?? { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' }
      if (next.hang_ms) return setTimeout(() => { try { send(200, { content: [], stop_reason: 'end_turn' }) } catch {} }, next.hang_ms)
      if (next.status) return send(next.status, next.body ?? { type: 'error', error: { type: 'api_error', message: 'Internal server error' } })
      send(200, { id: `msg_${log.length}`, type: 'message', role: 'assistant', model: j.model, content: next.content, stop_reason: next.stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } })
    })
  })
  return new Promise(r => server.listen(port, '127.0.0.1', () => r(server)))
}

if (import.meta.url === `file://${process.argv[1]}`) startFake(Number(process.argv[2] || 9913)).then(() => console.log('fake anthropic up'))
