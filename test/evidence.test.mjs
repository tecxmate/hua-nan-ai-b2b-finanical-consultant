// node --experimental-strip-types --test test/*.test.mjs : the deterministic evidence builder.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findAmounts, parseCnNumber, buildEvidence, riskFlags, laneOf, ageOn } from '../src/evidence.ts'

const amt = s => findAmounts(s).map(h => h.value)

test('Chinese and Arabic amounts normalise', () => {
  const cases = { '2萬': 20000, '兩萬': 20000, '2 萬元': 20000, '20,000': 20000, 'NT$20000': 20000, '1.5萬': 15000,
    '3千': 3000, '80萬': 800000, '一百萬': 1000000, '一百二十萬': 1200000, '十八萬': 180000, '3億': 300000000, '２萬': 20000 }
  for (const [s, v] of Object.entries(cases)) assert.deepEqual(amt(`請付 ${s} 給他`), [v], s)
  assert.equal(parseCnNumber('兩百萬'), 2000000)
})

test('phones, dates, codes, card digits and idioms are not amounts', () => {
  assert.deepEqual(amt('電話 0933222111，生日 1979-05-08'), [])
  assert.deepEqual(amt('驗證碼 231605'), [])
  assert.deepEqual(amt('卡號 4562-****-****-8812'), [])
  assert.deepEqual(amt('千萬不要轉，萬一被騙'), [])
  assert.deepEqual(amt('帳號 1001-2233-4455 轉 5000 元'), [5000])
})

const L = (id, role, text, extra = {}) => ({ id, ts: `2026-12-04T10:00:${String(id).padStart(2, '0')}`, role, text, audio_id: null, ...extra })

test('evidence with quote, mismatch on amount, missing field', () => {
  const lines = [L(1, 'customer', '我要付 2萬 給台灣鋼材公司貨款', { audio_id: 7 }), L(2, 'agent', '好的')]
  const ok = buildEvidence({ payee: '台灣鋼材股份有限公司', amount: 20000, purpose: '貨款' }, lines)
  assert.deepEqual(ok.mismatches, []); assert.deepEqual(ok.missing_evidence, [])
  const a = ok.evidence.find(e => e.field === 'amount')
  assert.equal(a.interaction_id, 1); assert.equal(a.audio_id, 7); assert.match(a.quote, /2萬/)
  assert.ok(ok.evidence.find(e => e.field === 'payee'))
  const bad = buildEvidence({ payee: '台灣鋼材股份有限公司', amount: 200000 }, lines)
  assert.equal(bad.mismatches.length, 1)
  assert.equal(bad.mismatches[0].field, 'amount'); assert.equal(bad.mismatches[0].action, 200000)
  assert.match(bad.mismatches[0].said, /2萬/); assert.deepEqual(bad.mismatches[0].said_values, [20000]); assert.equal(bad.mismatches[0].interaction_id, 1)
  const none = buildEvidence({ payee: '宏達材料', amount: 20000 }, lines)
  assert.deepEqual(none.missing_evidence, ['payee'])
})

test('channel switches: evidence, direction mismatch, missing', () => {
  const lines = [L(1, 'customer', '我不想再收簡訊行銷了'), L(2, 'customer', '請恢復 email 通知')]
  const r = buildEvidence({ changes: { block_sms: true, block_email: true, block_line: true } }, lines)
  assert.ok(r.evidence.find(e => e.field === 'changes.block_sms'))
  assert.deepEqual(r.mismatches.map(m => m.field), ['changes.block_email'])
  assert.deepEqual(r.missing_evidence, ['changes.block_line'])
})

test('card number by last 4 digits', () => {
  const r = buildEvidence({ card_no: '4562-****-****-8812' }, [L(1, 'customer', '尾號 8812 那張卡請凍結')])
  assert.equal(r.evidence[0].field, 'card_no'); assert.deepEqual(r.missing_evidence, [])
})

test('risk flags and lanes', () => {
  const checks = [{ id: 'identity_verified', pass: true }, { id: 'payee_registered', pass: true }]
  const lines = [L(1, 'customer', '付 2萬 給台灣鋼材'), L(2, 'agent', '已完成付款！')]
  const base = { action: 'pay_supplier', params: { payee: '台灣鋼材', amount: 20000 }, lines, since: null, priorPaymentsToPayee: 3, customerAge: 40, checks }
  assert.deepEqual(riskFlags({ ...base, pending: false }), [])
  assert.deepEqual(riskFlags({ ...base, pending: true }).map(f => f.code), ['agent_contradicts_gateway'])
  const many = riskFlags({ ...base, params: { payee: 'x', amount: 150000 }, pending: false, priorPaymentsToPayee: 0, customerAge: 70,
    lines: [L(1, 'customer', '檢察官說要轉到監管帳戶')] })
  assert.deepEqual(many.map(f => f.code), ['first_payment_to_payee', 'large_amount', 'senior_customer', 'distress_words'])
  assert.equal(laneOf({ checks, mismatches: [], missing_evidence: [], flags: [] }).lane, 'fast')
  const full = laneOf({ checks: [...checks, { id: 'sufficient_balance', label_zh: '餘額足夠', pass: false }], mismatches: [], missing_evidence: ['payee'], flags: many })
  assert.equal(full.lane, 'full'); assert.equal(full.lane_reasons.length, 6)
  assert.equal(laneOf({ checks: [], mismatches: [], missing_evidence: [], flags: [] }).lane, 'full')
  assert.equal(ageOn('1956-12-05', '2026-12-04'), 69); assert.equal(ageOn('1956-12-04', '2026-12-04'), 70)
})

test("a bare 6-digit line is an OTP read-back, not an amount", () => {
  assert.equal(findAmounts("526625").length, 0);
  assert.equal(findAmounts(" 048213 ").length, 0);
  assert.equal(findAmounts("轉 526625 元").length, 1);
});
