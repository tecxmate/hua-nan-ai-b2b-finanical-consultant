// node --experimental-strip-types --test test/*.test.mjs : the anonymous check-up (src/domain/checkup.ts)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { memoryDb } from './sqlite-adapter.mjs'
import { CHECKUP_SCHEMA, parseAnswers, gradeOf, offersOf, saveCheckup, checkupStats, isInvestmentGrade } from '../src/domain/checkup.ts'
import { customerMay } from '../src/auth.ts'

const A = (o = {}) => ({ ind: 'mfg', rev: 'm10_50', prob: 'none', ar: 'lt10', fx: 'no', ...o })
const db = () => { const d = memoryDb(); d.run(CHECKUP_SCHEMA); return d }

test('parseAnswers keeps exactly the five known codes and refuses anything else', () => {
  assert.deepEqual(parseAnswers({ ...A(), name: '王小明', company: '旭日' }), A(), 'extra fields are dropped, never stored')
  assert.equal(parseAnswers({ ...A(), prob: 'debt' }), null)
  assert.equal(parseAnswers({ ind: 'mfg' }), null)
  assert.equal(parseAnswers(['mfg']), null)
  assert.equal(parseAnswers(null), null)
  assert.equal(parseAnswers({ ...A(), rev: 10 }), null)
})

test('demo grade: a healthy business is A, cash trouble with overdue receivables is non-investment grade', () => {
  assert.equal(gradeOf(A()), 'A')
  assert.equal(gradeOf(A({ rev: 'gt200', prob: 'cost' })), 'A')
  assert.equal(gradeOf(A({ prob: 'cost', ar: 'p10_30' })), 'B')
  assert.equal(gradeOf(A({ prob: 'cash' })), 'C')
  assert.equal(gradeOf(A({ prob: 'cash', ar: 'p10_30' })), 'D')
  assert.equal(gradeOf(A({ prob: 'cash', ar: 'gt30', fx: 'often', rev: 'lt10' })), 'E')
  assert.ok(isInvestmentGrade('C') && !isInvestmentGrade('D'))
})

test('offers: the main problem first, extra offers from overdue receivables and FX, invest only alone', () => {
  assert.deepEqual(offersOf(A({ prob: 'cash' })), ['loan'])
  assert.deepEqual(offersOf(A({ prob: 'cash', ar: 'gt30', fx: 'often' })), ['loan', 'receivables', 'fx_hedge'])
  assert.deepEqual(offersOf(A({ prob: 'late', ar: 'gt30' })), ['receivables'])
  assert.deepEqual(offersOf(A()), ['invest'])
  assert.deepEqual(offersOf(A({ fx: 'often' })), ['fx_hedge'], 'invest drops out once there is a real need')
})

test('the stored row holds option codes, time and grade only; the SME gets offers, not the grade', () => {
  const d = db()
  const out = saveCheckup(d, A({ prob: 'cash' }), 1_800_000_000)
  assert.deepEqual(out, { offers: ['loan'] })
  const cols = d.all("SELECT name FROM pragma_table_info('checkups')").map(r => r.name)
  assert.deepEqual(cols, ['id', 'ts', 'ind', 'rev', 'prob', 'ar', 'fx', 'grade'])
})

test('stats count grades, problems and offers, and honour since', () => {
  const d = db()
  saveCheckup(d, A(), 1000)
  saveCheckup(d, A({ prob: 'cash', ar: 'gt30' }), 2000)
  saveCheckup(d, A({ prob: 'late', ind: 'food' }), 3000)
  const s = checkupStats(d, 0)
  assert.equal(s.n, 3)
  assert.equal(s.grades.A + s.grades.B + s.grades.C + s.grades.D + s.grades.E, 3)
  assert.equal(s.ig + s.nig, 3)
  assert.equal(s.grades.D, 1, 'cash + over 30% overdue = 5 points = D')
  assert.deepEqual([s.problems.none, s.problems.cash, s.problems.late], [1, 1, 1])
  assert.deepEqual([s.offers.invest, s.offers.loan, s.offers.receivables], [1, 1, 2])
  assert.equal(s.industries.food, 1)
  assert.equal(s.last_ts, 3000)
  const later = checkupStats(d, 2000)
  assert.equal(later.n, 2)
  assert.equal(checkupStats(d, 9999).n, 0)
  assert.equal(checkupStats(d, 9999).last_ts, null)
})

test('rows older than 30 days are deleted on the next save', () => {
  const d = db()
  saveCheckup(d, A(), 1000)
  saveCheckup(d, A(), 1000 + 31 * 86400)
  assert.equal(checkupStats(d, 0).n, 1)
})

test('a joined phone (customer cookie) may send a check-up but not read the bank-side totals', () => {
  assert.ok(customerMay('POST', '/api/checkup'))
  assert.ok(!customerMay('GET', '/api/checkup/stats'))
})
