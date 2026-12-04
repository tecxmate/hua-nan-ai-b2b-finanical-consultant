// node --experimental-strip-types --test test/*.test.mjs : roles, IP keys, argument limits (src/auth.ts)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roleToken, checkPair, customerMay, ipKey, tooLong, MAX_ARG } from '../src/auth.ts'
import { buildEvidence, laneOf, UNVERIFIED_REASON } from '../src/evidence.ts'

test('role tokens: per role, per tenant, per salt; checkPair verifies', async () => {
  const t = '0123456789abcdef'
  const [s, c, m] = await Promise.all(['staff', 'customer', 'mcp'].map(r => roleToken('salt', r, t)))
  assert.equal(new Set([s, c, m]).size, 3)
  assert.match(s, /^[0-9a-f]{32}$/)
  assert.notEqual(await roleToken('other', 'staff', t), s)
  assert.equal(await checkPair('salt', 'customer', `${t}.${c}`), t)
  assert.equal(await checkPair('salt', 'customer', `${t}.${m}`), null, 'an mcp token is not a customer token')
  assert.equal(await checkPair('salt', 'staff', `${t}.${c}`), null, 'a customer token is not a staff token')
  assert.equal(await checkPair('salt', 'mcp', t), null, 'bare tenant (old MCP URL) is refused')
  assert.equal(await checkPair('salt', 'mcp', `ffffffffffffffff.${m}`), null, 'token bound to its tenant')
  assert.equal(await checkPair('salt', 'mcp', null), null)
})

test('customer route allow-list', () => {
  for (const [m, p] of [['POST', '/api/chat'], ['POST', '/api/audio'], ['GET', '/api/approvals/pending'], ['POST', '/api/approve/3'], ['POST', '/api/reject/3'], ['GET', '/api/messages'], ['GET', '/api/whoami'], ['GET', '/api/case'], ['POST', '/api/form/verify_identity']])
    assert.ok(customerMay(m, p), `${m} ${p}`)
  for (const [m, p] of [['GET', '/api/console'], ['GET', '/api/review'], ['POST', '/api/review/1'], ['GET', '/api/interactions'], ['GET', '/api/sessions'], ['GET', '/api/review/stats'], ['GET', '/api/tools'], ['POST', '/api/tools/verify_identity'], ['POST', '/api/reset'], ['GET', '/api/audio/1'], ['POST', '/api/sessions/x/send'], ['GET', '/api/chat'], ['GET', '/api/forecast']])
    assert.ok(!customerMay(m, p), `${m} ${p}`)
})

test('IPv6 keyed by /64, IPv4 as is', () => {
  assert.equal(ipKey('203.0.113.7'), '203.0.113.7')
  assert.equal(ipKey('2001:db8:1234:5678:aaaa:bbbb:cccc:dddd'), '2001:db8:1234:5678::/64')
  assert.equal(ipKey('2001:db8:1234:5678::1'), '2001:db8:1234:5678::/64')
  assert.equal(ipKey('2001:0db8:0:0::1'), '2001:db8:0:0::/64')
  assert.equal(ipKey('2001:db8::1'), '2001:db8:0:0::/64')
  assert.equal(ipKey('::1'), '0:0:0:0::/64')
  assert.equal(ipKey('fe80::1%eth0'), 'fe80:0:0:0::/64')
  assert.equal(ipKey('2001:DB8:1234:5678::9'), ipKey('2001:db8:1234:5678:ffff::1'))
})

test('argument length caps', () => {
  assert.equal(tooLong({ a: 'x'.repeat(MAX_ARG) }), false)
  assert.equal(tooLong({ a: 'x'.repeat(MAX_ARG + 1) }), true)
  assert.equal(tooLong({ a: { b: ['ok', 'y'.repeat(MAX_ARG + 1)] } }), true)
  assert.equal(tooLong({ list: Array(201).fill(1) }), true)
})

test('external-agent transcript lines are evidence but unverified → full lane', () => {
  const lines = [{ id: 1, ts: 't', role: 'customer_reported', text: '付 2萬 給台灣鋼材', audio_id: null }]
  const r = buildEvidence({ payee: '台灣鋼材股份有限公司', amount: 20000 }, lines)
  assert.deepEqual(r.missing_evidence, [])
  assert.ok(r.evidence.every(e => e.verified === false))
  const lane = laneOf({ checks: [{ id: 'identity_verified', pass: true }], mismatches: [], missing_evidence: [], flags: [], evidence: r.evidence })
  assert.equal(lane.lane, 'full'); assert.deepEqual(lane.lane_reasons, [UNVERIFIED_REASON])
  const own = buildEvidence({ amount: 20000 }, [{ ...lines[0], role: 'customer' }])
  assert.equal(own.evidence[0].verified, true)
})
