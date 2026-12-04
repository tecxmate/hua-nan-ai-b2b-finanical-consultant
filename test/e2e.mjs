// End-to-end checks against a running `wrangler dev` with a scripted fake Anthropic API (test/fake-anthropic.mjs).
// Not part of `npm test` (it needs the Worker running). Two phases, each against its own dev server:
//
//   npx wrangler dev --local --port 8787 --var ANTHROPIC_API_KEY:fake --var ANTHROPIC_BASE_URL:http://127.0.0.1:9913 \
//       --var AGENT_TIMEOUT_MS:1500
//   node test/e2e.mjs main
//
//   npx wrangler dev --local --port 8787 --var ANTHROPIC_API_KEY:fake --var ANTHROPIC_BASE_URL:http://127.0.0.1:9913 \
//       --var TENANT_TURN_LIMIT:3 --var IP_DAILY_LIMIT:5 --var GLOBAL_DAILY_LIMIT:7 --var TOOL_IP_DAILY_LIMIT:6
//   node test/e2e.mjs quota
//
// .dev.vars must set IP_SALT, and MCP_ENABLED=true for the MCP checks (it is off by default). Every check prints ok/FAIL; the exit code is the number of failures.
import assert from 'node:assert/strict'
import { startFake } from './fake-anthropic.mjs'

const B = process.env.BASE || 'http://localhost:8787'
const FAKE = 'http://127.0.0.1:9913'
let failures = 0, passes = 0
async function check(name, fn) {
  try { await fn(); passes++; console.log('ok  ', name) } catch (e) { failures++; console.log('FAIL', name, '\n     ', String(e.message || e).split('\n').slice(0, 6).join('\n      ')) }
}

// ---------- a tiny browser: one cookie jar, optional fixed client IP ----------
function browser(ip) {
  const jar = {}
  const go = async (path, { method = 'GET', body, headers = {}, raw = false, redirect = 'manual' } = {}) => {
    const h = { ...headers }
    const c = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')
    if (c) h.cookie = c
    if (ip) h['cf-connecting-ip'] = ip
    if (body !== undefined && !raw) { h['content-type'] ??= 'application/json'; body = typeof body === 'string' ? body : JSON.stringify(body) }
    const r = await fetch(B + path, { method, headers: h, body, redirect })
    for (const sc of r.headers.getSetCookie?.() ?? []) { const [kv] = sc.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1) }
    const text = await r.text()
    let json = null
    try { json = JSON.parse(text) } catch {}
    return { status: r.status, json, text, headers: r.headers }
  }
  return { go, jar, post: (p, body, o = {}) => go(p, { method: 'POST', body, ...o }) }
}

const fake = {
  script: steps => fetch(FAKE + '/__script', { method: 'POST', body: JSON.stringify(steps) }),
  log: async () => (await fetch(FAKE + '/__log')).json(),
  reset: () => fetch(FAKE + '/__reset', { method: 'POST' }),
}
const text = t => ({ content: [{ type: 'text', text: t }], stop_reason: 'end_turn' })
let tu = 0
const tool = (name, input, extra = []) => ({ content: [...extra, { type: 'tool_use', id: `toolu_${++tu}`, name, input }], stop_reason: 'tool_use' })
const otpOf = async (staff) => {
  const sms = (await staff.go('/api/console')).json.sms
  return String(sms[0].body).match(/\d{6}/)[0]
}
const API_ERR = '⚠️ 模型服務暫時無法使用'
const NET_ERR = '⚠️ Network error'
const LIMIT = '試用額度已用完 Demo limit reached · 想問更多？告訴我們 official@tecxmate.com'

// ======================================================================================================
async function main() {
  const staff = browser()
  const first = await staff.go('/')
  const who = (await staff.go('/api/whoami')).json
  const T = who.tenant

  await check('first visit → staff cookie s.<tenant>.<token>', () => {
    assert.equal(first.status, 200)
    assert.match(staff.jar.fdb_t, /^s\.[0-9a-f]{16}\.[0-9a-f]{32}$/)
  })
  await check('staff whoami shape', () => {
    assert.deepEqual(Object.keys(who).sort(), ['bank', 'join_url', 'mcp_url', 'role', 'tenant', 'turns_left'])
    assert.equal(who.role, 'staff')
    assert.match(who.join_url, new RegExp(`/\\?join=${T}[0-9a-f]{32}$`))
    assert.match(who.mcp_url, new RegExp(`/mcp/${T}[0-9a-f]{32}$`))
  })
  const joinPath = new URL(who.join_url).pathname + new URL(who.join_url).search
  const mcpPath = new URL(who.mcp_url).pathname

  // ---------- roles ----------
  const cust = browser()
  await check('join link → 302 + customer cookie, no confirm for a fresh browser', async () => {
    const r = await cust.go(joinPath)
    assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/')
    assert.match(cust.jar.fdb_t, new RegExp(`^c\\.${T}\\.`))
  })
  await check('customer whoami is reduced', async () => {
    const r = await cust.go('/api/whoami')
    assert.deepEqual(Object.keys(r.json).sort(), ['role', 'turns_left']); assert.equal(r.json.role, 'customer')
  })
  for (const [m, p] of [['GET', '/api/console'], ['GET', '/api/review'], ['GET', '/api/review/stats'], ['GET', '/api/interactions?sid=x'], ['GET', '/api/sessions'], ['GET', '/api/tools'], ['POST', '/api/tools/get_fx_rates'], ['POST', '/api/reset'], ['GET', '/api/forecast'], ['GET', '/api/audio/1'], ['POST', '/api/review/1'], ['POST', '/api/sessions/x/takeover'], ['GET', '/api/sessions/x/suggestions']]) {
    await check(`customer ${m} ${p} → 403`, async () => {
      const r = await cust.go(p, { method: m, body: m === 'POST' ? {} : undefined })
      assert.equal(r.status, 403); assert.match(r.json.detail, /Staff only/)
    })
  }
  await check('customer may read pending approvals and messages', async () => {
    assert.equal((await cust.go('/api/approvals/pending')).status, 200)
    assert.equal((await cust.go('/api/messages?sid=x')).status, 200)
  })
  await check('join over a different cookie → confirm page, then 302 with confirm=1; role is customer only', async () => {
    const other = browser(); await other.go('/')
    const r = await other.go(joinPath)
    assert.equal(r.status, 200); assert.match(r.text, /加入這個示範銀行/); assert.match(r.text, /name="confirm"/)
    assert.match(other.jar.fdb_t, /^s\./, 'the confirm page sets no cookie')
    const r2 = await other.go(joinPath + '&confirm=1')
    assert.equal(r2.status, 302); assert.match(other.jar.fdb_t, new RegExp(`^c\\.${T}\\.`))
    // the owner joining their own QR on the same browser is also asked, and would become customer only
    const s2 = browser(); s2.jar.fdb_t = staff.jar.fdb_t
    assert.equal((await s2.go(joinPath)).status, 200)
  })
  await check('forged / old-style cookies are a new bank, never this one', async () => {
    const tok = who.mcp_url.split('/').pop().slice(16)
    for (const v of [T, `s.${T}.${tok}`, `c.${T}.${tok}`, `s.${T}.${'0'.repeat(32)}`]) {
      const b = browser(); b.jar.fdb_t = v
      const r = await b.go('/api/whoami')
      assert.equal(r.status, 200); assert.notEqual(r.json.tenant, T, v)
    }
  })
  await check('dotted <tenant>.<token> join form still accepted', async () => {
    const tokc = who.join_url.split('join=')[1].slice(16)
    const b = browser(); const r = await b.go(`/?join=${T}.${tokc}`)
    assert.equal(r.status, 302); assert.match(b.jar.fdb_t, /^c\./)
  })
  await check('bad join link → 400', async () => {
    assert.equal((await browser().go(`/?join=${T}.${'f'.repeat(32)}`)).status, 400)
    assert.equal((await browser().go(`/?join=${T}`)).status, 400)
  })

  // ---------- MCP ----------
  const rpc = (body) => fetch(B + mcpPath, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  await check('MCP: old bare-tenant URL and wrong token → 403', async () => {
    for (const p of [`/mcp/${T}`, `/mcp/${T}.${'0'.repeat(32)}`, `/mcp/${T}.${staff.jar.fdb_t.split('.')[2]}`, '/mcp', '/mcp/']) {
      const r = await fetch(B + p, { method: 'POST', body: '{}' }); assert.equal(r.status, 403, p)
    }
  })
  await check('MCP: initialize, tools/list (with log_transcript), GET 405, OPTIONS 204', async () => {
    let r = await (await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).json()
    assert.equal(r.result.serverInfo.name, 'formosa-demo-bank')
    r = await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()
    assert.ok(r.result.tools.some(t => t.name === 'log_transcript'))
    assert.equal((await fetch(B + mcpPath)).status, 405)
    assert.equal((await fetch(B + mcpPath, { method: 'OPTIONS' })).status, 204)
  })
  await check('MCP: batch with errors in it', async () => {
    const r = await (await rpc([
      { jsonrpc: '2.0', id: 1, method: 'ping' },
      { jsonrpc: '2.0', id: 2, method: 'nope' },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { id: 3, method: 'ping' },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'no_such_tool', arguments: {} } },
      { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_fx_rates', arguments: { session_id: 'b1' } } },
      { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'log_transcript', arguments: { session_id: 'b1', role: 'x', text: 'hi' } } },
      { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'search_faq', arguments: { session_id: 'b1', query: 'x'.repeat(2001) } } },
    ])).json()
    const by = Object.fromEntries(r.map(x => [x.id, x]))
    assert.equal(r.length, 7)
    assert.deepEqual(by[1].result, {}); assert.equal(by[2].error.code, -32601); assert.equal(by[3].error.code, -32600)
    assert.equal(by[4].error.code, -32602); assert.equal(by[5].result.isError, false)
    assert.equal(by[6].result.isError, true); assert.equal(by[7].result.isError, true)
    assert.match(by[7].result.content[0].text, /too long/)
  })
  await check('MCP: parse error, empty batch, oversized batch, oversized body', async () => {
    assert.equal((await rpc('{nope')).status, 400)
    assert.equal((await rpc('[]')).status, 400)
    assert.equal((await rpc(Array.from({ length: 51 }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'ping' })))).status, 400)
    assert.equal((await rpc(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(70000) } }))).status, 413)
  })
  await check('MCP: log_transcript stores customer_reported; payment with no evidence is held (M3)', async () => {
    const call = async (name, args) => JSON.parse((await (await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { session_id: 'mcp-pay', ...args } } })).json()).result.content[0].text)
    await call('verify_identity', { phone: '0933222111', birthday: '1979-05-08' })
    await call('confirm_otp', { code: await otpOf(staff) })
    const r = await call('pay_supplier', { payee: '台灣鋼材股份有限公司', amount: 20000, purpose: '貨款' })
    assert.equal(r.output.status, 'PENDING_STAFF_REVIEW', JSON.stringify(r))
    assert.equal(r.approval_id, null)
    await call('log_transcript', { role: 'customer', text: '付 2萬 給台灣鋼材' })
    const lines = (await staff.go('/api/interactions?sid=mcp-pay')).json
    assert.equal(lines.at(-1).role, 'customer_reported')
    const r2 = await call('pay_supplier', { payee: '台灣鋼材股份有限公司', amount: 20000, purpose: '貨款' })
    assert.equal(r2.output.status, 'PENDING_CUSTOMER_APPROVAL', 'reported evidence that matches lets the card through')
    const ap = (await staff.go('/api/review')).json.approvals.find(a => a.session === 'mcp-pay')
    assert.equal(ap.lane, 'full'); assert.ok(ap.lane_reasons.some(x => x.includes('證據來自外部代理轉述')))
    assert.ok(ap.evidence.every(e => e.verified === false))
  })
  await check('MCP audio: token URL works, bad token 403, oversize streamed body 413', async () => {
    const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVEfmt '), Buffer.alloc(32)])
    let r = await fetch(B + mcpPath + '/audio?session_id=a1&role=customer', { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav })
    assert.equal(r.status, 200)
    r = await fetch(B + `/mcp/${T}/audio?session_id=a1&role=customer`, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav })
    assert.equal(r.status, 403)
    // no Content-Length (a stream): the byte counter must stop it
    const big = new ReadableStream({ start(c) { for (let i = 0; i < 25; i++) c.enqueue(new Uint8Array(100_000)); c.close() } })
    r = await fetch(B + mcpPath + '/audio?session_id=a1&role=customer', { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: big, duplex: 'half' })
    assert.equal(r.status, 413)
  })

  // ---------- chat path against the fake model ----------
  await fake.reset()
  await check('chat: tool_use round + thinking preserved on the next turn', async () => {
    const thinking = { type: 'thinking', thinking: 'need rates', signature: 'sig-A' }
    await fake.script([tool('get_fx_rates', { currencies: ['USD'] }, [thinking]), text('USD 32.4')])
    const r = await staff.post('/api/chat', { sid: 'c1', text: '美金匯率？' })
    assert.equal(r.json.reply, 'USD 32.4'); assert.equal(r.json.calls.length, 1); assert.equal(r.json.calls[0].tool, 'get_fx_rates')
    await fake.script([text('不客氣')])
    await staff.post('/api/chat', { sid: 'c1', text: '謝謝' })
    const log = await fake.log()
    const req = log.at(-1).body
    const a = req.messages.find(m => m.role === 'assistant' && Array.isArray(m.content) && m.content.some(b => b.type === 'thinking'))
    assert.deepEqual(a.content[0], thinking)
    assert.deepEqual(req.messages.map(m => m.role), ['user', 'assistant', 'user', 'assistant', 'user'])
    assert.equal(log.at(-1).headers.beta, 'server-side-fallback-2026-07-01')
    assert.equal(req.fallbacks, 'default'); assert.equal(req.max_tokens, 16000); assert.ok(req.output_config.effort)
  })
  await check('chat: 12-round cap, then the next turn still has valid history', async () => {
    await fake.reset()
    await fake.script(Array.from({ length: 12 }, () => tool('get_fx_rates', {})))
    const r = await staff.post('/api/chat', { sid: 'c2', text: 'loop' })
    assert.match(r.json.reply, /too many steps/); assert.equal((await fake.log()).length, 12)
    await fake.script([text('back')])
    const r2 = await staff.post('/api/chat', { sid: 'c2', text: 'hello?' })
    assert.equal(r2.json.reply, 'back')
    const msgs = (await fake.log()).at(-1).body.messages
    for (let i = 1; i < msgs.length; i++) assert.notEqual(msgs[i].role, msgs[i - 1].role, 'roles alternate')
    const last = msgs.at(-1)
    assert.equal(last.content.at(-1).type, 'text'); assert.equal(last.content.at(-1).text, 'hello?')
    assert.equal(last.content[0].type, 'tool_result')
  })
  await check('chat: refusal', async () => {
    await fake.script([{ content: [], stop_reason: 'refusal' }])
    const r = await staff.post('/api/chat', { sid: 'c3', text: 'x' })
    assert.match(r.json.reply, /無法處理/)
  })
  await check('chat: voice channel adds the voice prompt', async () => {
    await fake.reset()
    await fake.script([text('ok'), text('ok')])
    await staff.post('/api/chat', { sid: 'c4', text: 'a', channel: 'text' })
    await staff.post('/api/chat', { sid: 'c4', text: 'b', channel: 'voice' })
    const [t, v] = (await fake.log()).map(x => x.body.system)
    assert.ok(v.length > t.length && v.startsWith(t))
  })
  await check('chat: lang "en"/"zh" appends a per-turn instruction after the stable prefix; clerk drafts too', async () => {
    await fake.reset()
    await fake.script([text('a'), text('b'), text('c'), text('d')])
    await staff.post('/api/chat', { sid: 'l1', text: 'hi' })
    await staff.post('/api/chat', { sid: 'l1', text: 'hi', lang: 'en' })
    await staff.post('/api/chat', { sid: 'l1', text: 'hi', lang: 'zh' })
    await staff.post('/api/chat', { sid: 'l1', text: 'hi', lang: 'fr' })
    const [plain, en, zh, other] = (await fake.log()).map(x => x.body.system)
    assert.ok(en.startsWith(plain) && en.includes('Reply in English') && en.includes('約定轉入帳號'))
    assert.ok(zh.startsWith(plain) && zh.includes('繁體中文'))
    assert.equal(other, plain, 'unknown lang = default')
    await staff.post('/api/sessions/l1/takeover', { clerk: 'A' })
    await fake.script([text('draft')])
    const r = await staff.post('/api/chat', { sid: 'l1', text: 'help', lang: 'en' })
    assert.equal(r.json.mode, 'clerk')
    const sys = (await fake.log()).at(-1).body.system
    assert.ok(sys.startsWith(plain) && sys.includes('clerk has taken over') && sys.trimEnd().endsWith('(約定轉入帳號).'))
    await staff.post('/api/sessions/l1/release', {})
  })
  await check('chat: API 500 → generic message, refunded, history untouched', async () => {
    await fake.reset()
    const before = (await staff.go('/api/whoami')).json.turns_left
    await fake.script([{ status: 500 }, { status: 500 }])
    const r = await staff.post('/api/chat', { sid: 'c5', text: 'hi' })
    assert.ok(r.json.reply.startsWith(API_ERR), r.json.reply); assert.ok(!/500|Internal/.test(r.json.reply), 'no API detail leaks')
    assert.equal(r.json.quota.left, before); assert.equal((await staff.go('/api/whoami')).json.turns_left, before)
    await fake.script([text('fine')])
    await staff.post('/api/chat', { sid: 'c5', text: 'again' })
    const msgs = (await fake.log()).at(-1).body.messages
    assert.deepEqual(msgs, [{ role: 'user', content: 'again' }])
  })
  await check('chat: timeout → network message, refunded', async () => {
    const before = (await staff.go('/api/whoami')).json.turns_left
    await fake.script([{ hang_ms: 2500 }, { hang_ms: 2500 }])
    const r = await staff.post('/api/chat', { sid: 'c6', text: 'hi' })
    assert.ok(r.json.reply.startsWith(NET_ERR), r.json.reply); assert.equal(r.json.quota.left, before)
  })
  await check('chat: failure after a tool round keeps the finished round, next turn is valid', async () => {
    await fake.reset()
    await fake.script([tool('get_fx_rates', {}), { status: 500 }, { status: 500 }])
    const r = await staff.post('/api/chat', { sid: 'c7', text: 'rates' })
    assert.ok(r.json.reply.startsWith(API_ERR))
    await fake.script([text('done')])
    await staff.post('/api/chat', { sid: 'c7', text: 'retry' })
    const msgs = (await fake.log()).at(-1).body.messages
    assert.deepEqual(msgs.map(m => m.role), ['user', 'assistant', 'user'])
    assert.equal(msgs[2].content[0].type, 'tool_result'); assert.equal(msgs[2].content.at(-1).text, 'retry')
  })
  await check('chat: no tool_use without its tool_result anywhere in saved history', async () => {
    const msgs = (await fake.log()).at(-1).body.messages
    const uses = msgs.flatMap(m => Array.isArray(m.content) ? m.content.filter(b => b.type === 'tool_use').map(b => b.id) : [])
    const results = msgs.flatMap(m => Array.isArray(m.content) ? m.content.filter(b => b.type === 'tool_result').map(b => b.tool_use_id) : [])
    assert.deepEqual(uses.sort(), results.sort())
  })

  // said-vs-done through chat
  const verify = async (b, sid) => {
    await fake.script([tool('verify_identity', { phone: '0933222111', birthday: '1979-05-08' }), text('code sent')])
    await b.post('/api/chat', { sid, text: '我是王大明 0933222111 1979-05-08' })
    const code = await otpOf(staff)
    await fake.script([tool('confirm_otp', { code }), text('verified')])
    return b.post('/api/chat', { sid, text: code })
  }
  await check('chat: said 2萬, model pays 200000 → held, no card, policy_review request with the mismatch', async () => {
    const v = await verify(staff, 'm1'); assert.equal(v.json.verified, true)
    await fake.script([tool('pay_supplier', { payee: '台灣鋼材股份有限公司', amount: 200000, purpose: '貨款' }), text('已送審')])
    const r = await staff.post('/api/chat', { sid: 'm1', text: '付 2萬 給台灣鋼材股份有限公司 貨款' })
    assert.equal(r.json.calls[0].output.status, 'PENDING_STAFF_REVIEW'); assert.ok(!r.json.pending_approval)
    const pend = (await cust.go('/api/approvals/pending')).json.approvals
    assert.ok(!pend.some(a => a.session === 'm1' && a.status === 'pending'), 'held card not shown to the customer')
    const cr = (await staff.go('/api/review?status=pending')).json.requests.find(x => x.session === 'm1')
    assert.equal(cr.source, 'policy_review'); assert.equal(cr.lane, 'full')
    assert.deepEqual(cr.mismatches.map(m => m.field), ['amount'])
  })
  await check('chat: said 2萬, model pays 20000 → normal approval card with code', async () => {
    await fake.script([tool('pay_supplier', { payee: '台灣鋼材股份有限公司', amount: 20000, purpose: '貨款' }), text('請放行')])
    const r = await staff.post('/api/chat', { sid: 'm1', text: '對，2萬 就好' })
    assert.equal(r.json.calls[0].output.status, 'PENDING_CUSTOMER_APPROVAL', JSON.stringify(r.json.calls[0].output))
    assert.match(String(r.json.pending_approval.confirm_code), /\d/)
  })
  await check('held request: accept with edits → fresh card, held card superseded; repeat → 409', async () => {
    const cr = (await staff.go('/api/review?status=pending')).json.requests.find(x => x.session === 'm1' && x.source === 'policy_review')
    const r = await staff.post(`/api/review/${cr.id}`, { accept: true, reviewer: '行員 A', note: '客戶說 2 萬', edits: { amount: 20000 } })
    assert.equal(r.status, 200, JSON.stringify(r.json))
    assert.equal(r.json.outcome, 'accepted_with_edits')
    const pend = (await cust.go('/api/approvals/pending')).json.approvals.filter(a => a.session === 'm1')
    assert.ok(pend.some(a => Number(a.amount) === 20000), JSON.stringify(pend))
    assert.ok(!pend.some(a => Number(a.amount) === 200000), 'the mismatched card never reaches the customer')
    const again = await staff.post(`/api/review/${cr.id}`, { accept: true, reviewer: '行員 A' })
    assert.equal(again.status, 409, JSON.stringify(again.json))
  })
  await check('chat: pay_card_bill said 2千, model pays 20000 → held too', async () => {
    await fake.script([tool('verify_identity', { phone: '0912345678', birthday: '1988-03-14' }), text('code sent')])
    await staff.post('/api/chat', { sid: 'cb1', text: '0912345678 1988-03-14' })
    const code = await otpOf(staff)
    await fake.script([tool('confirm_otp', { code }), text('verified')])
    await staff.post('/api/chat', { sid: 'cb1', text: code })
    await fake.script([tool('pay_card_bill', { amount: 20000 }), text('ok')])
    const r = await staff.post('/api/chat', { sid: 'cb1', text: '幫我繳信用卡費 2千' })
    assert.equal(r.json.calls[0].output.status, 'PENDING_STAFF_REVIEW', JSON.stringify(r.json.calls[0].output))
    await fake.script([tool('pay_card_bill', { amount: 'full' }), text('ok')])
    const r2 = await staff.post('/api/chat', { sid: 'cb1', text: '算了，繳全額' })
    assert.equal(r2.json.calls[0].output.status, 'PENDING_CUSTOMER_APPROVAL', JSON.stringify(r2.json.calls[0].output))
  })
  await check('chat: an OTP read back is not an amount (no false hold)', async () => {
    const v = await verify(staff, 'm2'); assert.equal(v.json.verified, true)
    await fake.script([tool('pay_supplier', { payee: '台灣鋼材股份有限公司', amount: 30000, purpose: '貨款' }), text('ok')])
    const r = await staff.post('/api/chat', { sid: 'm2', text: '付三萬給台灣鋼材' })
    assert.equal(r.json.calls[0].output.status, 'PENDING_CUSTOMER_APPROVAL')
  })

  // clerk mode
  await check('clerk mode end to end', async () => {
    await verify(cust, 'k1')
    assert.equal((await staff.post('/api/sessions/k1/takeover', { clerk: '行員 A' })).json.mode, 'clerk')
    await fake.reset()
    await fake.script([
      { content: [{ type: 'tool_use', id: 'toolu_k1', name: 'get_contact_preferences', input: {} }, { type: 'tool_use', id: 'toolu_k2', name: 'update_contact_preferences', input: { changes: { block_line: true } } }, { type: 'tool_use', id: 'toolu_k3', name: 'suggest_action', input: { name: 'update_contact_preferences', args: { changes: { block_line: true } }, reason: '停 LINE' } }], stop_reason: 'tool_use' },
      text('林小姐，已為您申請停止 LINE 行銷。'),
    ])
    const r = await cust.post('/api/chat', { sid: 'k1', text: '不要再用 LINE 推銷我' })
    assert.equal(r.json.reply, '行員已接手，請稍候'); assert.equal(r.json.mode, 'clerk'); assert.deepEqual(r.json.calls, [])
    const req = (await fake.log())[0].body
    assert.ok(req.system.includes('clerk has taken over'))
    const second = (await fake.log())[1].body.messages.at(-1).content
    assert.match(second.find(x => x.tool_use_id === 'toolu_k2').content, /CLERK_MODE/)
    const sg = (await staff.go('/api/sessions/k1/suggestions')).json
    assert.equal(sg.suggestions[0].actions[0].name, 'update_contact_preferences')
    const sessions = (await staff.go('/api/sessions')).json.sessions
    assert.equal(sessions.find(s => s.sid === 'k1').unread, 1)
    const act = await staff.post('/api/sessions/k1/act', { suggestion_id: sg.suggestions[0].id, action_index: 0 })
    assert.equal(act.json.output.status, 'PENDING_STAFF_REVIEW')
    assert.equal((await staff.post('/api/sessions/k1/act', { suggestion_id: sg.suggestions[0].id, action_index: 9 })).status, 400)
    await staff.post('/api/sessions/k1/send', { text: '已送審，核准後生效。', suggestion_id: sg.suggestions[0].id })
    const msgs = (await cust.go('/api/messages?sid=k1&after=0')).json
    assert.equal(msgs.mode, 'clerk'); assert.equal(msgs.messages.at(-1).text, '已送審，核准後生效。')
    assert.equal((await cust.go(`/api/messages?sid=k1&after=${msgs.messages.at(-1).id}`)).json.messages.length, 0)
    await staff.post('/api/sessions/k1/release', {})
    await fake.script([text('不客氣')])
    const r2 = await cust.post('/api/chat', { sid: 'k1', text: '謝謝' })
    assert.equal(r2.json.reply, '不客氣')
    assert.match((await fake.log()).at(-1).body.messages.at(-1).content, /已傳給客戶/)
  })

  // ---------- routes: bad input everywhere ----------
  await check('bad JSON / missing fields → 400, never 500', async () => {
    for (const [p, body] of [['/api/chat', '{nope'], ['/api/chat', {}], ['/api/chat', { sid: 's' }], ['/api/review/1', { accept: 'yes' }], ['/api/sessions/x/send', {}], ['/api/sessions/x/act', {}], ['/api/approve/1', '[1,2]']]) {
      const r = await staff.post(p, body)
      assert.ok(r.status >= 400 && r.status < 500 || (r.status === 200 && r.json), `${p} ${JSON.stringify(body)} → ${r.status} ${r.text.slice(0, 80)}`)
      assert.notEqual(r.status, 500)
    }
  })
  await check('huge bodies → 413', async () => {
    assert.equal((await staff.post('/api/chat', { sid: 's', text: 'x'.repeat(70000) })).status, 413)
    assert.equal((await staff.post('/api/tools/get_fx_rates', { sid: 's', args: { pad: 'x'.repeat(70000) } })).status, 413)
    assert.equal((await staff.post('/api/chat', { sid: 's', text: 'x'.repeat(2001) })).status, 400)
    const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(2_000_001 - 12)])
    assert.equal((await staff.go('/api/audio?sid=s&role=customer', { method: 'POST', body: wav, raw: true, headers: { 'content-type': 'audio/wav' } })).status, 413)
  })
  await check('long tool args → 400', async () => {
    assert.equal((await staff.post('/api/tools/search_faq', { sid: 's', args: { query: 'x'.repeat(2001) } })).status, 400)
  })
  await check('wrong methods → 405', async () => {
    for (const [m, p] of [['GET', '/api/chat'], ['POST', '/api/console'], ['GET', '/api/reset'], ['DELETE', '/api/review/1'], ['GET', '/api/tools/get_fx_rates'], ['POST', '/api/whoami'], ['GET', '/api/sessions/x/send'], ['POST', '/api/sessions/x/suggestions']])
      assert.equal((await staff.go(p, { method: m })).status, 405, `${m} ${p}`)
  })
  await check('unknown ids → 404', async () => {
    assert.equal((await staff.go('/api/audio/99999')).status, 404)
    assert.equal((await staff.post('/api/review/99999', { accept: true })).status, 404)
    assert.equal((await staff.post('/api/tools/nope', {})).status, 404)
    assert.equal((await staff.go('/api/nope')).status, 404)
    const ap = await staff.post('/api/approve/99999', { code: '1' })
    assert.ok(ap.status === 404 || (ap.json && (ap.json.error || ap.json.status !== 'approved')), JSON.stringify(ap.json))
  })
  await check("another tenant's ids → 404 / not found", async () => {
    const intr = browser(); await intr.go('/')
    const clip = (await staff.go('/api/audio?sid=s&role=customer', { method: 'POST', raw: true, body: Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')]), headers: { 'content-type': 'audio/wav' } })).json.audio_id
    assert.equal((await staff.go(`/api/audio/${clip}`)).status, 200)
    assert.equal((await intr.go(`/api/audio/${clip}`)).status, 404)
    const crId = (await staff.go('/api/review?status=pending')).json.requests[0].id
    assert.equal((await intr.post(`/api/review/${crId}`, { accept: true })).status, 404)
    const apId = (await staff.go('/api/review')).json.approvals[0]?.id
    if (apId) {
      const r = await intr.post(`/api/approve/${apId}`, { code: '000000' })
      assert.ok(r.status === 404 || r.json.error || r.json.status === 'not_found', JSON.stringify(r.json))
    }
    const sg = await intr.post('/api/sessions/k1/act', { suggestion_id: 1, action_index: 0 })
    assert.equal(sg.status, 400)
    assert.deepEqual((await intr.go('/api/interactions?sid=k1')).json, [])
  })
}

// ======================================================================================================
async function quota() {
  await fake.reset()
  const a = browser('203.0.113.1')
  await a.go('/')
  const turn = (b, sid = 'q') => b.post('/api/chat', { sid, text: 'hi' })
  await check('tenant limit: 3 turns then 429 with the friendly text', async () => {
    for (let i = 0; i < 3; i++) { const r = await turn(a); assert.equal(r.status, 200); assert.equal(r.json.quota.left, 2 - i) }
    const r = await turn(a)
    assert.equal(r.status, 429); assert.equal(r.json.reply, LIMIT); assert.equal(r.json.quota.reason, 'tenant'); assert.equal(r.json.quota.left, 0)
  })
  await check('IP limit: a second tenant on the same IP stops at 5 per day', async () => {
    const b = browser('203.0.113.1'); await b.go('/')
    assert.equal((await turn(b)).status, 200); assert.equal((await turn(b)).status, 200)
    const r = await turn(b); assert.equal(r.status, 429); assert.equal(r.json.quota.reason, 'network')
  })
  await check('IPv6 in the same /64 shares a cap', async () => {
    const c = browser('2001:db8:1:2::1'); await c.go('/')
    const d = browser('2001:db8:1:2:ffff::9'); await d.go('/')
    assert.equal((await turn(c)).status, 200)
    assert.equal((await turn(d)).status, 200)
  })
  await check('global limit: 7 per day across everyone', async () => {
    const e = browser('198.51.100.7'); await e.go('/')
    const r = await turn(e); assert.equal(r.status, 429, JSON.stringify(r.json)); assert.equal(r.json.quota.reason, 'global')
  })
  await check('state-changing staff calls count against the per-IP tool cap (6)', async () => {
    const f = browser('192.0.2.50'); await f.go('/')
    const codes = []
    codes.push((await f.post('/api/tools/get_fx_rates', { sid: 's', args: {} })).status)
    codes.push((await f.post('/api/sessions/x/takeover', { clerk: 'A' })).status)
    codes.push((await f.post('/api/sessions/x/send', { text: 'hi' })).status)
    codes.push((await f.post('/api/sessions/x/release', {})).status)
    codes.push((await f.post('/api/reject/1', {})).status)
    codes.push((await f.post('/api/approve/1', { code: '1' })).status)
    codes.push((await f.post('/api/review/1', { accept: false })).status)
    codes.push((await f.post('/api/reset', {})).status)
    assert.deepEqual(codes.slice(6), [429, 429], codes.join(','))
    assert.ok(codes.slice(0, 6).every(c => c !== 429), codes.join(','))
  })
}

const phase = process.argv[2] || 'main'
const server = await startFake()
try { await (phase === 'quota' ? quota() : main()) } finally { server.close() }
console.log(`\n${phase}: ${passes} passed, ${failures} failed`)
process.exit(failures)
