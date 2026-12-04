// node --experimental-strip-types --test test/*.test.mjs : the Worker's pure pieces, without Cloudflare.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handleMcpBody, mcpSchema, RateLimited, checkAudio, LOG_TRANSCRIPT, AUDIO_MAX_BYTES } from '../src/mcp.ts'

const TOOLS = [{ name: 'verify_identity', description: 'Step 1', input_schema: { type: 'object', properties: { phone: { type: 'string' } }, required: ['phone'] } }]
const seen = []
const exec = async (sid, name, args) => { seen.push({ sid, name, args }); return { output: { ok: true }, gateway: { decision: 'allow' }, approval_id: null } }
const rpc = (method, params, id = 1) => JSON.stringify({ jsonrpc: '2.0', id, method, params })

test('initialize echoes a supported protocol version and names the server', async () => {
  const r = await handleMcpBody(rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } }), TOOLS, exec)
  assert.equal(r.status, 200)
  assert.equal(r.body.result.protocolVersion, '2025-06-18')
  assert.equal(r.body.result.serverInfo.name, 'formosa-demo-bank')
  assert.ok(r.body.result.capabilities.tools)
  const r2 = await handleMcpBody(rpc('initialize', { protocolVersion: '1999-01-01' }), TOOLS, exec)
  assert.equal(r2.body.result.protocolVersion, '2025-11-25')
})

test('notifications get 202 and no body', async () => {
  const r = await handleMcpBody(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }), TOOLS, exec)
  assert.deepEqual(r, { status: 202, body: null })
})

test('tools/list adds a required session_id without touching the source schema', async () => {
  const r = await handleMcpBody(rpc('tools/list', {}), TOOLS, exec)
  const t = r.body.result.tools[0]
  assert.equal(t.name, 'verify_identity')
  assert.deepEqual(t.inputSchema.required, ['session_id', 'phone'])
  assert.ok(t.inputSchema.properties.session_id)
  assert.equal(TOOLS[0].input_schema.properties.session_id, undefined)
  assert.deepEqual(mcpSchema({ name: 'x', description: '', input_schema: { type: 'object' } }).required, ['session_id'])
})

test('tools/call strips session_id into the executor sid and returns text JSON', async () => {
  const r = await handleMcpBody(rpc('tools/call', { name: 'verify_identity', arguments: { session_id: 'call-1', phone: '0912' } }), TOOLS, exec)
  assert.equal(r.body.result.isError, false)
  assert.deepEqual(JSON.parse(r.body.result.content[0].text), { output: { ok: true }, gateway: { decision: 'allow' }, approval_id: null })
  assert.deepEqual(seen.at(-1), { sid: 'call-1', name: 'verify_identity', args: { phone: '0912' } })
})

test('errors: unknown tool, unknown method, parse error, rate limit', async () => {
  assert.equal((await handleMcpBody(rpc('tools/call', { name: 'nope' }), TOOLS, exec)).body.error.code, -32602)
  assert.equal((await handleMcpBody(rpc('resources/list', {}), TOOLS, exec)).body.error.code, -32601)
  const p = await handleMcpBody('{nope', TOOLS, exec)
  assert.equal(p.status, 400); assert.equal(p.body.error.code, -32700)
  const limited = async () => { throw new RateLimited('limit') }
  assert.equal((await handleMcpBody(rpc('tools/call', { name: 'verify_identity', arguments: {} }), TOOLS, limited)).body.error.code, -32000)
  const boom = async () => { throw new Error('db') }
  assert.equal((await handleMcpBody(rpc('tools/call', { name: 'verify_identity', arguments: {} }), TOOLS, boom)).body.result.isError, true)
})

test('ping and batches', async () => {
  const r = await handleMcpBody(JSON.stringify([JSON.parse(rpc('ping', {}, 7)), { jsonrpc: '2.0', method: 'notifications/initialized' }]), TOOLS, exec)
  assert.deepEqual(r.body, [{ jsonrpc: '2.0', id: 7, result: {} }])
})

test('checkAudio: allow-listed type with matching magic bytes only', () => {
  const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3])
  const wav = new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WAVEfmt ')])
  const ogg = new Uint8Array([...Buffer.from('OggS'), 0])
  const mp4 = new Uint8Array([0, 0, 0, 24, ...Buffer.from('ftypM4A ')])
  assert.deepEqual(checkAudio('audio/webm;codecs=opus', webm), { mime: 'audio/webm' })
  assert.deepEqual(checkAudio('audio/x-wav', wav), { mime: 'audio/wav' })
  assert.deepEqual(checkAudio('audio/ogg', ogg), { mime: 'audio/ogg' })
  assert.deepEqual(checkAudio('audio/mp4', mp4), { mime: 'audio/mp4' })
  assert.equal(checkAudio('text/html', webm).status, 415)
  assert.equal(checkAudio('audio/webm', wav).status, 415)
  assert.equal(checkAudio('audio/webm', new Uint8Array()).status, 400)
  const big = new Uint8Array(AUDIO_MAX_BYTES + 1); big.set([0x1a, 0x45, 0xdf, 0xa3])
  assert.equal(checkAudio('audio/webm', big).status, 413)
})

test('log_transcript is listed with session_id required, and an {error} payload is isError', async () => {
  const r = await handleMcpBody(rpc('tools/list', {}), [...TOOLS, LOG_TRANSCRIPT], exec)
  const t = r.body.result.tools.find(x => x.name === 'log_transcript')
  assert.deepEqual(t.inputSchema.required, ['session_id', 'role', 'text'])
  const bad = async () => ({ error: 'role must be customer or agent' })
  const c = await handleMcpBody(rpc('tools/call', { name: 'log_transcript', arguments: { session_id: 's', role: 'x', text: 'hi' } }), [LOG_TRANSCRIPT], bad)
  assert.equal(c.body.result.isError, true)
})

test('tts helpers: language and both melotts output shapes', async () => {
  const { ttsLang, decodeTtsAudio, ttsInput, TTS_MAX } = await import('../src/tts.ts')
  assert.deepEqual(ttsInput('@cf/deepgram/aura-2-en', 'hi', 'en'), { text: 'hi', speaker: 'luna', encoding: 'mp3' })
  assert.deepEqual(ttsInput('@cf/myshell-ai/melotts', '你好', 'zh'), { prompt: '你好', lang: 'zh' })
  const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2])); c.enqueue(new Uint8Array([3])); c.close() } })
  assert.deepEqual(await decodeTtsAudio(stream), new Uint8Array([1, 2, 3]))
  const huge = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(11)); c.close() } })
  assert.equal(await decodeTtsAudio(huge, 10), null)
  assert.equal(ttsLang('en', '你好'), 'en'); assert.equal(ttsLang(undefined, '你好'), 'zh'); assert.equal(ttsLang('fr', 'hello'), 'en')
  const mp3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0])
  assert.deepEqual(await decodeTtsAudio(mp3), mp3)
  assert.deepEqual(await decodeTtsAudio({ audio: Buffer.from(mp3).toString('base64') }), mp3)
  assert.deepEqual(await decodeTtsAudio(mp3.buffer), mp3)
  for (const bad of [null, {}, { audio: '' }, { audio: '%%%' }, 'x', new Uint8Array()]) assert.equal(await decodeTtsAudio(bad), null)
  assert.equal(TTS_MAX, 600)
})
