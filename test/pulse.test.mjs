// PULSE domain: deterministic RM-portal numbers and the shared A/B/C engine. No LLM, no JCIC.
import test from "node:test";
import assert from "node:assert/strict";
import { memoryDb } from "./sqlite-adapter.mjs";
import * as rt from "../src/domain/runtime.ts";
import * as pulse from "../src/domain/pulse.ts";
import { grantConsent } from "../src/domain/consent.ts";
import { PLATFORM_SOURCE, PLATFORM_SCOPES } from "../src/domain/journey.ts";
import { OTHER_BANK_A_SOURCE } from "../src/domain/sme.ts";

const now = new Date("2026-12-04T08:00:00Z");
function bank(consent = true) {
  const db = memoryDb();
  rt.resetAll(db, now);
  if (consent) for (const c of ["C007", "C008"]) {
    grantConsent({ db, now }, c, PLATFORM_SOURCE, PLATFORM_SCOPES, "test", 90);
    grantConsent({ db, now }, c, OTHER_BANK_A_SOURCE, ["balances", "transactions"], "test", 90);
  }
  return db;
}

test("cashLine applies collections, costs and monthly extra; finds the low", () => {
  const ev = [{ day: 10, amount: 100, kind: "ar" }, { day: 20, amount: -300, kind: "ap" }];
  const b = pulse.cashLine(1000, ev);
  assert.deepEqual(b.low, { day: 20, balance: 800 });
  assert.equal(b.points.at(-1).day, 90);
  assert.equal(pulse.cashLine(1000, ev, { collect: 0.8 }).low.balance, 780);
  assert.equal(pulse.cashLine(1000, ev, { cost: 1.1 }).low.balance, 770);
  assert.equal(pulse.cashLine(1000, ev, { rate: 0.12, debt: 1000 }).points.at(-1).balance, 800 - 30);
});

test("stressTest: 3 lines, breach flag at the safe level, worst line named", () => {
  const ev = [{ day: 5, amount: 1_000_000, kind: "ar" }, { day: 30, amount: -1_500_000, kind: "ap" }];
  const s = pulse.stressTest(1_200_000, ev, 0);
  assert.equal(s.lines.length, 3);
  assert.equal(s.base.low.balance, 700_000);
  assert.equal(s.base.breach, false);
  const c = s.lines.find((l) => l.key === "collect");
  assert.equal(c.low.balance, 500_000);
  assert.equal(c.breach, false);
  const k = s.lines.find((l) => l.key === "cost");
  assert.equal(k.low.balance, 550_000);
  assert.ok(["low", "medium", "high"].includes(s.verdict));
});

test("solutionOptions: A covers the need, B is smaller, C is no loan; capped at the limit", () => {
  const o = pulse.solutionOptions({ low: -200_000, overdue: 400_000 });
  const [A, B, C] = o.options;
  assert.equal(A.loan, 700_000);
  assert.equal(A.low_after, 500_000);
  assert.equal(B.loan, 500_000);
  assert.equal(B.collected, 200_000);
  assert.equal(C.loan, 0);
  assert.equal(C.breach, true);
  assert.equal(o.recommended, "B");
  assert.equal(A.interest_90d, Math.round(700_000 * 0.025 * 90 / 365));
  assert.equal(pulse.solutionOptions({ low: -200_000, overdue: 0, limit: 300_000 }).options[0].loan, 300_000);
  assert.equal(pulse.solutionOptions({ low: 900_000, overdue: 0 }).recommended, "C");
  assert.deepEqual(pulse.solutionOptions({ low: 900_000, overdue: 0 }).options.map((o) => o.id), ["C"]);
});

test("lifecycleForecast: four quarters from the next one, peak named, dated events placed", () => {
  const l = pulse.lifecycleForecast({ asOf: "2026-12-04", cycleDays: 30,
    periods: [["2025-11/12", 100], ["2026-01/02", 110], ["2026-03/04", 120], ["2026-05/06", 130], ["2026-07/08", 140], ["2026-09/10", 150]].map(([period, s]) => ({ period, sales: s * 10_000 })),
    dated: [{ date: "2027-01-01", amount: 650_000, kind: "fx", label_zh: "x", label_en: "x" }] });
  assert.deepEqual(l.quarters.map((q) => q.label), ["Q1 2027", "Q2 2027", "Q3 2027", "Q4 2027"]);
  assert.equal(l.peak, "Q1 2027");
  assert.equal(l.quarters[0].events.length, 1);
  assert.ok(l.quarters[3].revenue > l.quarters[1].revenue);
});

test("rmPulse: prospect without consent is unknown; with consent it has lendable, 2 points, 4 summary lines", () => {
  assert.equal(pulse.rmPulse(bank(false), "C007", now).state, "unknown");
  const p = pulse.rmPulse(bank(), "C007", now);
  assert.equal(p.state, "opportunity");
  assert.ok(p.lendable > 0);
  assert.equal(p.points.length, 2);
  assert.equal(p.summary.length, 4);
  assert.ok(p.summary.every((s) => s.src && s.src.zh && s.src.en));
  assert.equal(p.stress.lines.length, 3);
  assert.equal(p.solutions.options.length, 3);
  assert.equal(p.lifecycle.quarters.length, 4);
  assert.ok(p.checks.some((c) => c.human));
  assert.ok(!JSON.stringify(p).includes("credit_bureau"));
});

test("rmPulse never reads JCIC: same output with or without the credit-inquiry consent", () => {
  const a = bank(), b = bank();
  grantConsent({ db: b, now }, "C007", "jcic", ["credit_report"], "test", 90);
  assert.deepEqual(pulse.rmPulse(a, "C007", now), pulse.rmPulse(b, "C007", now));
});

test("portfolio groups every company and counts add up", () => {
  const p = pulse.portfolio(bank(false), now);
  assert.equal(p.groups.reduce((t, g) => t + g.count, 0), p.total);
  assert.ok(p.groups.find((g) => g.key === "unknown").count >= 2);
});
