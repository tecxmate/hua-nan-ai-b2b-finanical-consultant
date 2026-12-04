// node --experimental-strip-types --test test/*.test.mjs : the Worker's pure pieces, without Cloudflare.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handleMcpBody, mcpSchema, RateLimited } from '../src/mcp.ts'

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
