// node --experimental-strip-types --test test/*.test.mjs : test customers built from choices on /new (src/domain/custom.ts)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memoryDb } from './sqlite-adapter.mjs'
import * as rt from '../src/domain/runtime.ts'
import { REVENUE, GAP_TARGET, MAX_CUSTOM, IND } from '../src/domain/custom.ts'
import { INDUSTRY_RISK } from '../src/domain/credit.ts'

const T0 = new Date('2026-12-04T03:00:00Z')
const fresh = () => { const db = memoryDb(); rt.resetAll(db, T0); return db }
const ex = (db, sid, name, args = {}) => rt.execute(db, sid, name, args, T0)
const code = db => String(db.all('SELECT body FROM sms ORDER BY id DESC')[0].body).split('驗證碼 ')[1].slice(0, 6)
function signIn(db, sid, c) {
  const v = ex(db, sid, 'verify_identity', { phone: c.phone, birthday: c.birthday, ...(c.tax_id ? { tax_id: c.tax_id } : {}), kind: c.kind })
  assert.equal(v.output.step, 'OTP_SENT')
  assert.ok(!v.output.new_customer, 'the details find the customer just built, not a fresh copy')
  assert.equal(ex(db, sid, 'confirm_otp', { code: code(db) }).output.verified, true)
  assert.equal(rt.sessionState(db, sid).customer_id, c.id)
}
const B = (o = {}) => ({ ind: 'food', rev: 'm10_50', prob: 'cash', ar: 'gt30', fx: 'some', ...o })

test('every problem × overdue × FX answer runs the whole SME journey, and the cash gap follows the answer', () => {
  let n = 0
  for (const prob of ['cash', 'late', 'fx', 'cost', 'none']) for (const ar of ['lt10', 'p10_30', 'gt30', 'unknown']) for (const fx of ['no', 'some', 'often']) {
    const db = fresh()
    const ind = ['mfg', 'trade', 'food', 'tech', 'other'][n % 5], rev = ['lt10', 'm10_50', 'm50_200', 'gt200'][n % 4]
    n++
    const a = { ind, rev, prob, ar, fx }, tag = JSON.stringify(a)
    const c = rt.createCustom(db, 'business', a, T0)
    assert.match(c.id, /^N\d{3}$/, tag)
    assert.ok(c.company && !/旭日|undefined/.test(c.company), tag)
    const sid = 's' + n
    signIn(db, sid, c)
    const ck = ex(db, sid, 'start_business_checkup', { consent_confirmed: true }).output.checkup
    assert.equal(ck.company, c.company, tag)
    const monthly = REVENUE[rev] / 12
    if (GAP_TARGET[prob] === null) assert.equal(ck.cash_gap, 0, tag + ' no gap when nothing is wrong')
    else assert.ok(Math.abs(ck.cash_gap - GAP_TARGET[prob] * monthly) <= Math.max(2000, monthly * 0.06), `${tag} gap ${ck.cash_gap} vs ${GAP_TARGET[prob] * monthly}`)
    // overdue receivables: none for "under 10%", some otherwise
    assert.equal(ck.overdue_receivables.length === 0, ar === 'lt10', tag)
    assert.equal(ck.fx_needs.length, { no: 0, some: 1, often: 2 }[fx], tag)
    const hr = ex(db, sid, 'business_health_report').output
    assert.ok(!hr.error && hr.rows.length >= 6, tag + ' ' + JSON.stringify(hr).slice(0, 200))
    const plan = ex(db, sid, 'create_service_plan').output.case
    assert.equal(plan.steps.length, 5, tag)
    const pc = ex(db, sid, 'precheck_sme_loan').output
    assert.ok(pc.amount >= 100_000 && pc.amount <= 1_000_000 && pc.why_zh, tag)
    const f = ex(db, sid, 'prepare_fx_remittance').output
    if (fx === 'no') assert.equal(f.error, 'NO_OPEN_FX_INVOICE', tag)
    else assert.equal(f.status, 'PREPARED', tag + ' ' + JSON.stringify(f).slice(0, 200))
    const row = rt.consoleSnapshot(db, T0).opportunities.find(o => o.customer_id === c.id)
    assert.ok(row && row.company === c.company, tag)
  }
  assert.equal(n, 60)
})

test('revenue band scales the 401 filings; costs squeeze the margin', () => {
  const db = fresh()
  const small = rt.createCustom(db, 'business', B({ rev: 'lt10' }), T0)
  const big = rt.createCustom(db, 'business', B({ rev: 'gt200', prob: 'cost' }), T0)
  const sum = id => db.all('SELECT SUM(sales) AS s, SUM(purchases) AS p FROM sme_401 WHERE customer_id=?', id)[0]
  assert.ok(Math.abs(sum(small.id).s - 6_000_000) < 10_000)
  assert.ok(Math.abs(sum(big.id).s - 300_000_000) < 300_000)
  assert.ok(sum(big.id).p / sum(big.id).s > sum(small.id).p / sum(small.id).s, 'rising costs mean a higher purchase ratio')
  assert.equal(db.all('SELECT count(*) AS n FROM sme_401 WHERE customer_id=?', small.id)[0].n, 6)
})

test('a person: age, income and need shape the copy of 林美玲', () => {
  const db = fresh()
  const rich = rt.createCustom(db, 'personal', { age: 'a40', income: 'gt150', need: 'invest' }, T0)
  const young = rt.createCustom(db, 'personal', { age: 'a20', income: 'lt40', need: 'dispute' }, T0)
  const old = rt.createCustom(db, 'personal', { age: 'a65', income: 'm40_80', need: 'save' }, T0)
  const bal = id => db.all("SELECT SUM(balance) AS b FROM accounts WHERE customer_id=? AND currency='TWD'", id)[0].b
  assert.ok(bal(rich.id) > bal(young.id) * 5)
  const seg = id => db.all('SELECT segment, tags FROM customers WHERE id=?', id)[0]
  assert.equal(seg(old.id).segment, 'Senior')
  assert.equal(seg(young.id).segment, 'Youth')
  assert.match(seg(rich.id).tags, /想開始投資/)
  assert.equal(Number(rich.birthday.slice(0, 4)), 2026 - 45)
  signIn(db, 'p1', young)
  assert.ok(ex(db, 'p1', 'list_accounts').output.accounts.length >= 2)
  assert.ok(ex(db, 'p1', 'get_cards').output.cards.length >= 1)
  const payees = db.all('SELECT name FROM payees WHERE customer_id=?', young.id).map(r => r.name)
  const mom = young.name.slice(0, 1) + '媽媽'
  assert.ok(payees.includes(mom), mom)
  if (mom !== '林媽媽') assert.ok(!payees.includes('林媽媽'), 'the copied payee is renamed')
})

test('bad answers are refused; one demo bank holds at most MAX_CUSTOM test customers', () => {
  const db = fresh()
  assert.equal(rt.createCustom(db, 'business', { ...B(), prob: 'x' }, T0).error, 'BAD_ANSWERS')
  assert.equal(rt.createCustom(db, 'personal', { age: 'a20' }, T0).error, 'BAD_ANSWERS')
  for (let i = 0; i < MAX_CUSTOM; i++) assert.ok(rt.createCustom(db, 'personal', { age: 'a30', income: 'm40_80', need: 'pay' }, T0).id)
  assert.equal(rt.createCustom(db, 'business', B(), T0).error, 'TOO_MANY')
})

test('every industry a test company can have is in the credit view\'s INDUSTRY_RISK table (zh and en notes)', () => {
  for (const [k, ind] of Object.entries(IND)) {
    const r = INDUSTRY_RISK[ind.code]
    assert.ok(r, `${k} (${ind.code}) has no INDUSTRY_RISK entry, so its credit view says 查無同業分類`)
    assert.ok(r.note && r.note_en, `${ind.code} has both notes`)
  }
})
