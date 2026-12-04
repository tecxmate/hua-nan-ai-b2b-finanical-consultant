// node --experimental-strip-types --test test/*.test.mjs
// Realistic utterances against the evidence builder. The two failure modes that matter:
//   false MISMATCH → a correct case is held / sent to full review (and, through exec(), a payment is held);
//   false MATCH    → a wrong action gets evidence and can reach the fast lane.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findAmounts, buildEvidence } from '../src/evidence.ts'

const amounts = s => findAmounts(s).map(h => h.value)

// ---------- 1. what is (and is not) an amount, in full sentences ----------
const AMOUNT_CASES = [
  ['我要付 2萬 給台灣鋼材', [20000]],
  ['幫我轉兩萬塊給我媽', [20000]],
  ['付款 2 萬元整', [20000]],
  ['請匯 20,000 到宏達材料', [20000]],
  ['轉 NT$20000 給他', [20000]],
  ['大概 1.5萬 左右', [15000]],
  ['繳 3千 的卡費', [3000]],
  ['付 80萬 給新的供應商', [800000]],
  ['一百萬可以轉嗎', [1000000]],
  ['付一百二十萬給台灣鋼材', [1200000]],
  ['兩萬五就好', [25000]],
  ['先付 2萬5 給他們', [25000]],
  ['十八萬的貨款', [180000]],
  ['付１８萬給台灣鋼材', [180000]],
  ['pay 20k to Taiwan Steel', [20000]],
  ['please send $1,500 to my landlord', [1500]],
  ['transfer 1.2 million to the new supplier', [1200000]],
  ['wire NT$ 250,000 today', [250000]],
  ['I want to pay 500 dollars', [500]],
  ['付 18 萬，加運費 5,000', [180000, 5000]],
  // identifiers, dates, codes, phones — never amounts
  ['我是王大明，電話 0933222111，生日 1979-05-08', []],
  ['手機 0912 345 678，生日 1988/03/14', []],
  ['my number is +886 912-345-678', []],
  ['驗證碼是 231605', []],
  ['231605', []],
  ['是 482913', []],
  ['8812', []],
  ['尾號 8812 那張卡', []],
  ['卡號末四碼 4455', []],
  ['帳號 1001-2233-4455', []],
  ['我的帳號是 100122334455', []],
  ['發票 12345 那筆', []],
  ['轉到台新銀行 812 的帳戶', []],
  ['銀行代碼 999，帳號 1234567', []],
  ['812 台新銀行', []],
  ['付 500 給台新銀行的帳戶', [500]],
  ['bank code 822 please', []],
  ['invoice #2031 is overdue', []],
  ['2026.12.04 那天付款', []],
  ['2026年12月4日', []],
  ['我 1979 年出生', []],
  ['利率是不是 100%', []],
  ['第 120 期', []],
  ['下午 3:30 打給我', []],
  ['萬事達卡被盜刷', []],
  ['千萬不要轉給他', []],
  ['萬一被騙怎麼辦', []],
  ['百分之五的手續費', []],
  ['一下就好', []],
  ['三十分鐘後再打', []],
]

test('amounts in sentences', () => {
  for (const [s, want] of AMOUNT_CASES) assert.deepEqual(amounts(s), want, s)
  assert.ok(AMOUNT_CASES.length >= 45)
})

// ---------- 2. evidence / mismatch / missing on whole conversations ----------
let n = 0
const L = (role, text, extra = {}) => ({ id: ++n, ts: `2026-12-04T10:${String(n).padStart(2, '0')}:00`, role, text, audio_id: null, ...extra })
const conv = (...pairs) => pairs.map(([r, t]) => L(r, t))
const PAYEES = ['台灣鋼材股份有限公司', '宏達材料有限公司', '快速匯款服務有限公司']

const CONVERSATIONS = [
  // [name, lines, params, {mismatch, missing, evidence}]
  ['plain match', conv(['customer', '付 18 萬給台灣鋼材']), { payee: '台灣鋼材股份有限公司', amount: 180000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['balance question then pay', conv(['customer', '我戶頭還有 120 萬嗎？'], ['agent', '有的'], ['customer', '那付 18 萬給台灣鋼材']), { payee: '台灣鋼材股份有限公司', amount: 180000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['balance question only, agent proposes amount', conv(['customer', '我有 50 萬嗎'], ['agent', '要付 18 萬給台灣鋼材嗎？'], ['customer', '好，付給台灣鋼材']), { payee: '台灣鋼材股份有限公司', amount: 180000 }, { mismatch: [], missing: ['amount'], evidence: ['payee'] }],
  ['said 2萬, action 200000', conv(['customer', '付 2萬 給台灣鋼材']), { payee: '台灣鋼材股份有限公司', amount: 200000 }, { mismatch: ['amount'], missing: [], evidence: ['payee'] }],
  ['said 兩萬, action 20000', conv(['customer', '付兩萬給台灣鋼材']), { payee: '台灣鋼材股份有限公司', amount: 20000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['corrected amount, action uses old one', conv(['customer', '付 2萬 給台灣鋼材'], ['agent', '好'], ['customer', '不對，改成 3萬']), { payee: '台灣鋼材股份有限公司', amount: 20000 }, { mismatch: ['amount'], missing: [], evidence: ['amount', 'payee'] }],
  ['corrected amount, action uses new one', conv(['customer', '付 2萬 給台灣鋼材'], ['customer', '不對，改成 3萬']), { payee: '台灣鋼材股份有限公司', amount: 30000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['two payments in one call', conv(['customer', '付 18 萬給台灣鋼材'], ['customer', '再付 5萬 給宏達材料']), { payee: '宏達材料有限公司', amount: 50000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['sum of goods + freight', conv(['customer', '付台灣鋼材 18 萬，加運費 5,000']), { payee: '台灣鋼材股份有限公司', amount: 185000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['identity line + OTP, then amount', conv(['customer', '我是王大明，電話 0933222111，生日 1979-05-08'], ['customer', '231605'], ['customer', '付 2萬 給台灣鋼材']), { payee: '台灣鋼材股份有限公司', amount: 20000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['OTP only, agent made up amount', conv(['customer', '0933222111 1979-05-08'], ['customer', '482913'], ['customer', '幫我付台灣鋼材的貨款']), { payee: '台灣鋼材股份有限公司', amount: 180000 }, { mismatch: [], missing: ['amount'], evidence: ['payee'] }],
  ['different known payee named', conv(['customer', '付 2萬 給宏達材料']), { payee: '台灣鋼材股份有限公司', amount: 20000 }, { mismatch: ['payee'], missing: [], evidence: ['amount'] }],
  ['payee not mentioned at all', conv(['customer', '付 2萬 貨款']), { payee: '台灣鋼材股份有限公司', amount: 20000 }, { mismatch: [], missing: ['payee'], evidence: ['amount'] }],
  ['English payee with suffix', conv(['customer', 'pay 20k to taiwan steel please']), { payee: 'Taiwan Steel Co., Ltd.', amount: 20000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['English said 20k, action 2000', conv(['customer', 'send 20k to Taiwan Steel']), { payee: 'Taiwan Steel Co., Ltd.', amount: 2000 }, { mismatch: ['amount'], missing: [], evidence: ['payee'] }],
  ['card by last 4', conv(['customer', '尾號 8812 那張卡請凍結']), { card_no: '4562-****-****-8812' }, { mismatch: [], missing: [], evidence: ['card_no'] }],
  ['card number not said', conv(['customer', '我的信用卡被盜刷了']), { card_no: '4562-****-****-8812' }, { mismatch: [], missing: ['card_no'], evidence: [] }],
  ['account by digits', conv(['customer', '從 1001-2233-4455 轉 5000 元']), { from_account: '1001-2233-4455', amount: 5000 }, { mismatch: [], missing: [], evidence: ['amount', 'from_account'] }],
  ['block sms', conv(['customer', '以後不要再傳簡訊行銷給我']), { changes: { block_sms: true } }, { mismatch: [], missing: [], evidence: ['changes.block_sms'] }],
  ['unblock asked, action blocks', conv(['customer', '我想恢復收 email 優惠']), { changes: { block_email: true } }, { mismatch: ['changes.block_email'], missing: [], evidence: [] }],
  ['block line (not "online")', conv(['customer', '網銀 online 很好用，但不要 LINE 推銷']), { changes: { block_line: true } }, { mismatch: [], missing: [], evidence: ['changes.block_line'] }],
  ['"online" is not LINE', conv(['customer', 'online banking 不要再寄 email']), { changes: { block_line: true } }, { mismatch: [], missing: ['changes.block_line'], evidence: [] }],
  ['"approve" is not the app', conv(['customer', 'I approve, stop the emails']), { changes: { block_app_push: true } }, { mismatch: [], missing: ['changes.block_app_push'], evidence: [] }],
  ['agent lines never count as evidence', conv(['agent', '我幫您付 2萬 給台灣鋼材'], ['customer', '好']), { payee: '台灣鋼材股份有限公司', amount: 20000 }, { mismatch: [], missing: ['amount', 'payee'], evidence: [] }],
  ['loan consult amount', conv(['customer', '我想申請 300萬 週轉金']), { amount: 3000000 }, { mismatch: [], missing: [], evidence: ['amount'] }],
  ['date and amount in one line', conv(['customer', '12/25 前付 5萬 給宏達材料']), { payee: '宏達材料有限公司', amount: 50000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
  ['phone and amount in one line', conv(['customer', '我電話 0912 345 678，付 3千 給宏達']), { payee: '宏達材料有限公司', amount: 3000 }, { mismatch: [], missing: [], evidence: ['amount', 'payee'] }],
]

test('conversations: evidence, mismatches, missing', () => {
  for (const [name, lines, params, want] of CONVERSATIONS) {
    const r = buildEvidence(params, lines, { knownPayees: PAYEES })
    assert.deepEqual(r.mismatches.map(m => m.field).sort(), [...want.mismatch].sort(), `${name}: mismatches ${JSON.stringify(r.mismatches)}`)
    assert.deepEqual([...r.missing_evidence].sort(), [...want.missing].sort(), `${name}: missing`)
    assert.deepEqual([...new Set(r.evidence.map(e => e.field))].sort(), [...want.evidence].sort(), `${name}: evidence`)
    for (const e of r.evidence) {
      const line = lines.find(l => l.id === e.interaction_id)
      assert.equal(line.role, 'customer', `${name}: evidence must quote the customer`)
      assert.ok(e.quote.length <= 60 && e.quote.length > 0, `${name}: quote length ${e.quote}`)
    }
  }
})

test('mismatch shows only the line that counts, not every number in the call', () => {
  const lines = conv(['customer', '我戶頭有 5 萬嗎'], ['customer', '轉到銀行代碼 999，台新銀行 812 那個'], ['customer', '付 2萬 給台灣鋼材'])
  const r = buildEvidence({ payee: '台灣鋼材股份有限公司', amount: 200000 }, lines, { knownPayees: PAYEES })
  assert.equal(r.mismatches.length, 1)
  assert.match(r.mismatches[0].said, /付 2萬 給台灣鋼材/); assert.ok(!/999|812|5 萬/.test(r.mismatches[0].said))
  assert.deepEqual(r.mismatches[0].said_values, [20000]); assert.equal(r.mismatches[0].interaction_id, lines[2].id)
})

test('quotes point at the right words', () => {
  const r = buildEvidence({ payee: 'Taiwan Steel Co., Ltd.', amount: 20000 }, conv(['customer', 'ok so please pay 20k to taiwan  steel today thanks']), {})
  const p = r.evidence.find(e => e.field === 'payee')
  assert.match(p.quote, /taiwan\s+steel/)
  const a = r.evidence.find(e => e.field === 'amount')
  assert.match(a.quote, /20k/)
})
