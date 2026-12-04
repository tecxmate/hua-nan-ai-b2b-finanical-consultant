// HuaNan PULSE｜華企智脈: the RM portal's numbers (bank side) and the SME's twin / A-B-C options (customer side).
// Everything here is deterministic code over the seeded, consented data, never the LLM. Labelled 模擬資料 · 示範.
// Firewall: nothing here reads 聯徵 (credit_bureau). The bank-only parts (grade, suggested limit) come from
// creditAssessment with audience "sme", which never touches JCIC; they are only returned on staff routes.
// The AI never makes the credit decision: every output is a suggestion that a human approves.
import type { Ctx, Db, Row } from "./util.ts";
import { addDays, all, daysBetween, fmt0, one, today } from "./util.ts";
import { loadSession } from "./bank.ts";
import { computeCheckup, LOAN_RATE, LOAN_TERM_MONTHS, annuityPayment, PLATFORM_SOURCE } from "./journey.ts";
import { creditAssessment } from "./credit.ts";
import { consentValid } from "./consent.ts";

export const SAFE_LEVEL = 500_000;
export const HORIZON = 90;
export const STRESS = [
  { key: "collect", zh: "收款 −20%", en: "Collections −20%", collect: 0.8, cost: 1, rate: 0 },
  { key: "cost", zh: "成本 +10%", en: "Costs +10%", collect: 1, cost: 1.1, rate: 0 },
  { key: "rate", zh: "利率 +1 個百分點", en: "Rate +1pt", collect: 1, cost: 1, rate: 0.01 },
] as const;

/** Money with the sign in front: −NT$461,300. */
export const nt = (x: number) => `${x < 0 ? "−" : ""}NT$${fmt0(Math.abs(x))}`;
const ctxOf = (db: Db, now?: Date): Ctx => ({ db, now: now ?? new Date() });
const r10k = (x: number) => Math.ceil(x / 10_000) * 10_000;

export type Ev = { day: number; amount: number; kind: string };
export type Pt = { day: number; balance: number };

// ---------------------------------------------------------------- pure engines (tested directly)

/** Balance line for events under a scenario: inflows × collect, outflows × cost, plus extra interest on debt at +rate
 *  charged monthly (days 30, 60, 90) and a flat extra monthly cost. Returns points at day 0, each event day and the horizon. */
export function cashLine(start: number, events: Ev[], s: { collect?: number; cost?: number; rate?: number; debt?: number; extraMonthly?: number } = {},
  horizon = HORIZON): { points: Pt[]; low: Pt } {
  const collect = s.collect ?? 1, cost = s.cost ?? 1;
  const evs: Ev[] = events.filter((e) => e.day <= horizon).map((e) => ({ ...e, amount: e.amount >= 0 ? e.amount * collect : e.amount * cost }));
  const monthlyExtra = (s.rate ? ((s.debt ?? 0) * s.rate) / 12 : 0) + (s.extraMonthly ?? 0);
  if (monthlyExtra) for (let d = 30; d <= horizon; d += 30) evs.push({ day: d, amount: -monthlyExtra, kind: "stress" });
  evs.sort((a, b) => a.day - b.day);
  const points: Pt[] = [{ day: 0, balance: Math.round(start) }];
  let bal = start;
  let low: Pt = { day: 0, balance: Math.round(start) };
  for (const e of evs) {
    bal += e.amount;
    const last = points[points.length - 1];
    if (last.day === e.day) last.balance = Math.round(bal);
    else points.push({ day: e.day, balance: Math.round(bal) });
    if (bal < low.balance) low = { day: e.day, balance: Math.round(bal) };
  }
  if (points[points.length - 1].day !== horizon) points.push({ day: horizon, balance: Math.round(bal) });
  return { points, low };
}

/** The three stress lines plus the baseline, each with its lowest point and whether it breaches SAFE_LEVEL. */
export type Line = { key: string; zh: string; en: string; points: Pt[]; low: Pt; breach: boolean };
export function stressTest(start: number, events: Ev[], debt: number): { horizon: number; safe_level: number; base: { points: Pt[]; low: Pt; breach: boolean }; lines: Line[]; worst: string; verdict: string } {
  const base = cashLine(start, events);
  const lines: Line[] = STRESS.map((s) => {
    const l = cashLine(start, events, { collect: s.collect, cost: s.cost, rate: s.rate, debt });
    return { key: s.key, zh: s.zh, en: s.en, points: l.points, low: l.low, breach: l.low.balance < SAFE_LEVEL };
  });
  const worst = [...lines].sort((a, b) => a.low.balance - b.low.balance)[0];
  const breaches = lines.filter((l) => l.breach).length + (base.low.balance < SAFE_LEVEL ? 1 : 0);
  const verdict = base.low.balance < 0 ? "high" : breaches >= 2 ? "high" : breaches === 1 ? "medium" : "low";
  return { horizon: HORIZON, safe_level: SAFE_LEVEL, base: { points: base.points, low: base.low, breach: base.low.balance < SAFE_LEVEL }, lines, worst: worst.key, verdict };
}

/** A / B / C, shared by the customer (/pulse) and the RM portal so both sides show the same three options.
 *  A: a loan that covers the gap plus the safe level. B: a smaller loan plus collecting half the overdue receivables.
 *  C: no loan, collect the overdue receivables. Capped at the suggested limit when one is known (bank side passes it). */
export function solutionOptions(i: { low: number; overdue: number; limit?: number | null; rate?: number; months?: number }): Row {
  const rate = i.rate ?? LOAN_RATE, months = i.months ?? LOAN_TERM_MONTHS;
  const need = Math.max(0, SAFE_LEVEL - i.low);
  const cap = (x: number) => (i.limit != null && i.limit > 0 ? Math.min(x, i.limit) : x);
  const half = Math.round(i.overdue * 0.5);
  const mk = (id: string, loan: number, collected: number, t: { title_zh: string; title_en: string; steps_zh: string[]; steps_en: string[] }) => {
    const low = i.low + loan + collected;
    return { id, ...t, loan, collected, monthly_payment: loan ? Math.round(annuityPayment(loan, rate, months)) : 0,
      interest_90d: Math.round((loan * rate * 90) / 365), low_after: Math.round(low), breach: low < SAFE_LEVEL };
  };
  const loanA = need > 0 ? cap(r10k(need)) : 0;
  let loanB = need > 0 ? cap(r10k(Math.max(0, need - half))) : 0;
  if (loanA > 0 && loanB >= loanA) loanB = r10k(loanA / 2); // both capped at the limit: B is the smaller loan
  const options = [
    mk("A", loanA, 0, { title_zh: "週轉金貸款", title_en: "Working-capital loan",
      steps_zh: [`貸款 ${nt(loanA)}（信保，示範）`, "撥款後現金不低於安全水位"], steps_en: [`Borrow ${nt(loanA)} (guaranteed, demo)`, "Cash stays above the safe level"] }),
    mk("B", loanB, half, { title_zh: "較小貸款＋催收", title_en: "Smaller loan + collections",
      steps_zh: [`貸款 ${nt(loanB)}`, `收回逾期應收一半 ${nt(half)}`], steps_en: [`Borrow ${nt(loanB)}`, `Collect half the overdue receivables, ${nt(half)}`] }),
    mk("C", 0, i.overdue, { title_zh: "不貸款", title_en: "No loan",
      steps_zh: [`收回全部逾期應收 ${nt(i.overdue)}`, "與供應商協商付款期"], steps_en: [`Collect all overdue receivables, ${nt(i.overdue)}`, "Ask suppliers for longer terms"] }),
  ];
  // Recommend the cheapest option that keeps cash above the safe level: C, then B, then A.
  // If none does, the one that leaves the most cash.
  const safe = ["C", "B", "A"].find((id) => !options.find((o) => o.id === id)!.breach);
  const recommended = need === 0 ? "C" : safe ?? [...options].sort((a, b) => b.low_after - a.low_after)[0].id;
  // No loan needed: only C is a real option (A/B at NT$0 would be noise).
  return { options: need === 0 ? options.filter((o) => o.id === "C") : options, recommended, safe_level: SAFE_LEVEL, need, demo: true };
}

/** Next-12-month funding need per quarter from the 401 trend, seasonality and dated orders/payments. Pure. */
export function lifecycleForecast(i: { asOf: string; periods: { period: string; sales: number }[]; cycleDays: number;
  dated: { date: string; amount: number; kind: "fx" | "order" | "renewal"; label_zh: string; label_en: string }[] }): Row {
  const sales = i.periods.map((p) => Number(p.sales));
  const n = sales.length;
  const growth = n >= 2 && sales[0] > 0 ? (sales[n - 1] / sales[0]) ** (1 / (n - 1)) - 1 : 0; // per bi-monthly period
  const mean = n ? sales.reduce((t, x) => t + x, 0) / n : 0;
  // Seasonality per calendar bi-month (index 0 = Jan/Feb) from the detrended series.
  const season: number[] = Array(6).fill(1);
  i.periods.forEach((p, k) => {
    const m = Number(String(p.period).slice(5, 7)) || 1;
    const trend = sales[0] * (1 + growth) ** k;
    if (trend > 0) season[Math.floor((m - 1) / 2)] = sales[k] / trend;
  });
  const y0 = Number(i.asOf.slice(0, 4)), m0 = Number(i.asOf.slice(5, 7));
  const quarters: Row[] = [];
  let qy = m0 >= 10 ? y0 + 1 : y0, q = m0 >= 10 ? 1 : Math.floor((m0 - 1) / 3) + 2;
  for (let k = 0; k < 4; k++) {
    // monthly sales for the 3 months of the quarter: last period's sales/2 grown monthly, × seasonality
    let rev = 0;
    for (let mm = (q - 1) * 3 + 1; mm <= q * 3; mm++) {
      const monthsAhead = (qy - y0) * 12 + mm - m0;
      const base = n ? (sales[n - 1] / 2) * (1 + growth) ** (monthsAhead / 2) : mean / 2;
      rev += base * season[Math.floor((mm - 1) / 2)];
    }
    const start = `${qy}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01`;
    const end = q === 4 ? `${qy + 1}-01-01` : `${qy}-${String(q * 3 + 1).padStart(2, "0")}-01`;
    const evs = i.dated.filter((d) => d.date >= start && d.date < end);
    const wc = Math.round(((rev / 90) * i.cycleDays) / 10_000) * 10_000;
    const fx = evs.filter((d) => d.kind !== "renewal").reduce((t, d) => t + d.amount, 0);
    quarters.push({ label: `Q${q} ${qy}`, start, revenue: Math.round(rev), need: wc + fx, wc, events: evs });
    q += 1;
    if (q > 4) { q = 1; qy += 1; }
  }
  const peak = quarters.reduce((a, b) => (Number(b.need) > Number(a.need) ? b : a), quarters[0]);
  quarters.forEach((x, k) => { x.trend = k === 0 ? "start" : Number(x.need) > Number(quarters[k - 1].need) ? "bigger" : Number(x.need) < Number(quarters[k - 1].need) ? "smaller" : "same"; });
  return { quarters, peak: peak.label, peak_need: peak.need, growth_per_period: Math.round(growth * 1000) / 1000, demo: true };
}

// ---------------------------------------------------------------- data assembly

/** 90-day events: the check-up's dated 60-day events, then a run-rate month from the 401 (collections vs costs) for 61-90. */
function events90(ctx: Ctx, cid: string, ck: Row): { start: number; events: Ev[]; runRate: boolean } {
  const evs: Ev[] = (ck.timeline as Row[]).map((e) => ({ day: Number(e.day), amount: Number(e.amount), kind: String(e.kind) }));
  const p = one(ctx, "SELECT * FROM company_profiles WHERE customer_id=?", cid) as Row;
  const rows = all(ctx, "SELECT sales, purchases FROM sme_401 WHERE customer_id=? ORDER BY period", cid);
  let runRate = false;
  if (rows.length) {
    const last = rows[rows.length - 1];
    const rec = (() => { try { return (JSON.parse(String(p.recurring || "[]")) as Row[]).reduce((t, r) => t + Number(r.amount), 0); } catch { return 0; } })();
    const sales = Number(last.sales) / 2, purch = Number(last.purchases) / 2;
    evs.push({ day: 75, amount: Math.round(sales), kind: "ar" });
    evs.push({ day: 75, amount: -Math.round(purch + rec + Number(p.opex_other_monthly ?? 0) + Number(p.debt_service_monthly ?? 0)), kind: "ap" });
    runRate = true;
  }
  return { start: Number(ck.start_cash), events: evs, runRate };
}

function hasData(ctx: Ctx, cid: string): boolean {
  const prospect = one(ctx, "SELECT segment FROM customers WHERE id=?", cid)?.segment === "PROSPECT";
  return !prospect || consentValid(ctx, cid, PLATFORM_SOURCE, "einvoice");
}

const SRC_LABEL: Record<string, [string, string]> = {
  f401: ["401 營業稅申報（融資平台）", "VAT 401 filings (platform)"], einv: ["電子發票（融資平台）", "E-invoices (platform)"],
  ob: ["他行開放銀行", "Other-bank Open Banking"], own: ["本行帳務", "Our own records"], calc: ["程式計算", "Computed by code"],
  invoice: ["外幣發票", "Foreign invoice"], score: ["計分卡（程式，非 AI）", "Scorecard (code, not AI)"], reg: ["商工登記", "Company registry"],
  consent: ["客戶授權紀錄", "Customer consent record"],
};
const INDUSTRY_EN: Record<string, string> = { F102170: "Food & grocery wholesale · international trade", F401010: "International trade", CB01010: "Machinery manufacturing" };
const src = (k: string) => ({ key: k, zh: SRC_LABEL[k]?.[0] ?? k, en: SRC_LABEL[k]?.[1] ?? k });
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Everything the RM portal shows for one customer. Staff only. */
export function rmPulse(db: Db, cid: string, now?: Date): Row {
  const ctx = ctxOf(db, now);
  const p = one(ctx, "SELECT * FROM company_profiles WHERE customer_id=?", cid);
  if (!p) return { error: "NOT_BUSINESS_CUSTOMER" };
  const T = today(ctx);
  const base = { customer_id: cid, company: p.company, as_of: T, demo: true, safe_level: SAFE_LEVEL };
  if (!hasData(ctx, cid)) {
    // Only public registry data before consent: what the business is (never e-invoices, accounts or JCIC).
    const code = String(p.industry_code ?? "");
    let items: string[] = [];
    try { items = (JSON.parse(String(p.business_items || "[]")) as string[]).map((x) => String(x).replace(/^[A-Z0-9]+\s*/, "")); } catch { /* none */ }
    return { ...base, state: "unknown", known: { industry_zh: items.join(" · ") || "—", industry_en: INDUSTRY_EN[code] ?? "Registered business",
      founded: String(p.founded ?? "").slice(0, 4), employees: p.employees ?? null, src: src("reg") } };
  }
  const ck = computeCheckup(ctx, cid);
  const cr = creditAssessment(ctx, cid, { audience: "sme" }); // no JCIC, ever
  const credit = "error" in cr ? null : cr;
  const ar = all(ctx, "SELECT amount FROM invoices WHERE customer_id=? AND kind='ar' AND status='open'", cid).reduce((t, r) => t + Number(r.amount), 0);
  const overdue = Number(ck.overdue_total ?? 0), share = ar > 0 ? overdue / ar : 0;
  const fx = (ck.fx_needs as Row[]);
  const fxTotal = fx.reduce((t, f) => t + Number(f.twd_estimate ?? 0), 0);
  const gap = Number(ck.cash_gap ?? 0);
  const ei = one(ctx, "SELECT * FROM einvoice_summary WHERE customer_id=?", cid);
  const top = Number(ei?.top_buyer_share ?? 0);
  const s401 = all(ctx, "SELECT period, sales, purchases FROM sme_401 WHERE customer_id=? ORDER BY period", cid);
  const rev12 = s401.reduce((t, r) => t + Number(r.sales), 0);
  const growth = s401.length >= 2 && Number(s401[0].sales) > 0 ? Number(s401[s401.length - 1].sales) / Number(s401[0].sales) - 1 : null;

  // Opportunity: approach points, ranked by money at stake
  const pts: Row[] = [];
  if (gap > 0) pts.push({ key: "gap", w: gap, zh: `現金缺口 ${nt(gap)}（${String(ck.first_negative_date)}）`, en: `Cash gap ${nt(gap)} on ${String(ck.first_negative_date)}`,
    product_zh: "信保週轉金", product_en: "Guaranteed working capital", why_zh: "60 天現金預測轉負", why_en: "The 60-day cash forecast turns negative", src: [src("ob"), src("calc")] });
  for (const f of fx.slice(0, 1)) pts.push({ key: "fx", w: Number(f.twd_estimate ?? 0), zh: `外匯付款 ${String(f.currency)} ${fmt0(Number(f.amount))} 到期 ${String(f.due)}`,
    en: `FX payment ${String(f.currency)} ${fmt0(Number(f.amount))} due ${String(f.due)}`, product_zh: "外匯＋貿易融資", product_en: "FX + trade finance",
    why_zh: `約 ${nt(Number(f.twd_estimate ?? 0))}，${String(f.supplier)}`, why_en: `About ${nt(Number(f.twd_estimate ?? 0))} to ${String(f.supplier)}`, src: [src("invoice")] });
  if (share >= 0.25) pts.push({ key: "overdue", w: overdue, zh: `逾期應收 ${pct(share)}`, en: `Overdue receivables ${pct(share)}`, product_zh: "應收帳款融資", product_en: "Receivables financing",
    why_zh: `${nt(overdue)} 逾期未收`, why_en: `${nt(overdue)} past due`, src: [src(ck.field_sources ? String((ck.field_sources as Row).receivables_payables) : "einv")] });
  if (top >= 0.2) pts.push({ key: "conc", w: rev12 * top * 0.05, zh: `最大客戶占 ${pct(top)}`, en: `Largest customer ${pct(top)} of sales`, product_zh: "應收承購／信用保險", product_en: "Factoring / credit insurance",
    why_zh: String(ei?.top_buyer ?? ""), why_en: "Concentration risk", src: [src("einv")] });
  pts.sort((a, b) => Number(b.w) - Number(a.w));
  const state = gap > 0 || share >= 0.25 || fxTotal > 0 ? "opportunity" : "healthy";

  const summary = [
    growth != null ? { zh: `近 12 月營收 ${nt(rev12)}，成長 ${pct(growth)}`, en: `12-month revenue ${nt(rev12)}, growth ${pct(growth)}`, src: src("f401") } : null,
    { zh: `現金 ${nt(Number(ck.start_cash))}；60 天低點 ${nt(Number(ck.lowest_balance))}`, en: `Cash ${nt(Number(ck.start_cash))}; 60-day low ${nt(Number(ck.lowest_balance))}`, src: src((ck.field_sources as Row).start_cash ? String(((ck.field_sources as Row).start_cash as string[])[0] ?? "own") : "own") },
    { zh: `未收應收 ${nt(ar)}，逾期 ${pct(share)}`, en: `Open receivables ${nt(ar)}, ${pct(share)} overdue`, src: src(String(((ck.field_sources as Row).receivables_payables as string[])[0] ?? "own")) },
    credit ? { zh: `評等 ${String(credit.grade)}，建議額度 ${nt(Number(credit.suggested_limit))}`, en: `Grade ${String(credit.grade)}, suggested limit ${nt(Number(credit.suggested_limit))}`, src: src("score") }
      : fxTotal ? { zh: `外匯需求約 ${nt(fxTotal)}`, en: `FX needs about ${nt(fxTotal)}`, src: src("invoice") } : null,
    { zh: `成立 ${String(p.founded ?? "").slice(0, 4)}，員工 ${String(p.employees ?? "—")} 人`, en: `Founded ${String(p.founded ?? "").slice(0, 4)}, ${String(p.employees ?? "—")} employees`, src: src("reg") },
  ].filter(Boolean).slice(0, 4);

  // Risk + stress
  const debt = Number(p.debt_service_monthly ?? 0) * 24 + Number(credit?.requested ?? 0);
  const { start, events, runRate } = events90(ctx, cid, ck);
  const stress = { ...stressTest(start, events, debt), run_rate: runRate };

  // Checks the agent handled; failures go to the human
  const dscrF = credit ? (credit.factors as Row[]).find((f) => f.key === "dscr") : null;
  const einvSales = Number(ei?.sales_total ?? 0);
  const checks: Row[] = [
    consentValid(ctx, cid, PLATFORM_SOURCE, "401")
      ? { zh: "融資平台資料授權有效（401）", en: "Platform data consent valid (401)", ok: true, src: src("consent") }
      : { zh: "融資平台資料授權（401）：尚未取得，無法計算可承作額度", en: "Platform data consent (401): not yet given, so no lendable amount", ok: false, src: src("consent") },
    { zh: "公司登記查核", en: "Company registration found", ok: true, src: src("reg") },
    ...(rev12 && einvSales ? [{ zh: "401 營收與電子發票一致（±10%）", en: "401 revenue matches e-invoices (±10%)", ok: Math.abs(rev12 - einvSales) / einvSales <= 0.1, src: src("f401") }] : []),
    ...(dscrF ? [{ zh: "償債能力 DSCR ≥ 1.25", en: "Debt service cover ≥ 1.25", ok: Number(dscrF.points) >= 12, src: src("score") }] : []),
    { zh: "逾期應收 ≤ 30%", en: "Overdue receivables ≤ 30%", ok: share <= 0.3, src: src("einv") },
    { zh: `壓力測試不低於 ${nt(SAFE_LEVEL)}`, en: `Stress test stays above ${nt(SAFE_LEVEL)}`, ok: stress.lines.every((l) => !l.breach), src: src("calc") },
    { zh: "聯徵：行員於客戶授權後查詢", en: "JCIC: staff check after the customer consents", ok: false, human: true, src: { key: "jcic", zh: "聯徵（不回流行銷）", en: "JCIC (never for marketing)" } },
  ];

  // Solutions (same engine as the customer) + bank extras
  const sol = solutionOptions({ low: stress.base.low.balance, overdue, limit: credit ? Number(credit.suggested_limit) : null });
  const conditions = [
    { zh: "聯徵查詢（客戶授權後）", en: "JCIC check (after customer consent)" },
    { zh: "信保送保資格", en: "SMEG guarantee eligibility" },
    ...(overdue > 0 ? [{ zh: "逾期應收對帳", en: "Reconcile the overdue receivables" }] : []),
    ...(fxTotal > 0 ? [{ zh: "外幣發票與報關文件", en: "Foreign invoice and customs papers" }] : []),
  ];

  // Lifecycle
  const ap = all(ctx, "SELECT amount FROM invoices WHERE customer_id=? AND kind='ap' AND status='open'", cid).reduce((t, r) => t + Number(r.amount), 0);
  const purch12 = s401.reduce((t, r) => t + Number(r.purchases), 0);
  const dso = rev12 > 0 ? (ar / rev12) * 365 : 30, dpo = purch12 > 0 ? (ap / purch12) * 365 : 30;
  const cycleDays = Math.max(15, Math.round(dso - dpo + 30)); // + ~30 days of inventory for a trading/manufacturing firm (示範)
  const dated = [
    ...fx.map((f) => ({ date: String(f.due), amount: Number(f.twd_estimate ?? 0), kind: "fx" as const, label_zh: `海外訂單付款 → 貿易融資`, label_en: "Overseas order → trade finance" })),
    { date: addDays(T, 270), amount: 0, kind: "renewal" as const, label_zh: "額度續約檢視", label_en: "Limit renewal review" },
  ];
  const life = lifecycleForecast({ asOf: T, periods: s401.map((r) => ({ period: String(r.period), sales: Number(r.sales) })), cycleDays, dated });
  const top0 = pts[0];
  const nba = top0 ? { zh: `聯絡客戶：${String(top0.product_zh)}`, en: `Call the customer: ${String(top0.product_en)}`, owner_zh: "客戶經理（您）", owner_en: "RM (you)", due: addDays(T, 3) }
    : { zh: "季度關懷電話", en: "Quarterly check-in call", owner_zh: "客戶經理（您）", owner_en: "RM (you)", due: addDays(T, 30) };

  return { ...base, state, lendable: credit ? Number(credit.suggested_limit) : null, grade: credit?.grade ?? null,
    points: pts.slice(0, 2).map(({ w: _w, ...r }) => r), summary, stress, checks, solutions: { ...sol, conditions },
    lifecycle: { ...life, nba }, segment: segmentOf(state, stress.base.low.balance) };
}

/** Growth opportunity / Stable / Needs care. Needs care = the baseline cash line itself goes negative. */
export function segmentOf(state: string, baseLow: number): string {
  if (state === "unknown") return "unknown";
  if (baseLow < 0) return "care";
  return state === "opportunity" ? "growth" : "stable";
}

/** Whole-bank view: groups, to-dos and case ageing. No invented bank revenue. Staff only. */
export function portfolio(db: Db, now?: Date): Row {
  const ctx = ctxOf(db, now);
  const T = today(ctx);
  const items = all(ctx, "SELECT customer_id, company FROM company_profiles ORDER BY customer_id").map((r) => {
    let x: Row;
    try { x = rmPulse(db, String(r.customer_id), now); } catch { x = { state: "unknown" }; }
    return { customer_id: r.customer_id, company: r.company, segment: x.segment ?? "unknown", lendable: x.lendable ?? null, nba: (x.lifecycle as Row | undefined)?.nba ?? null };
  });
  const groups = ["growth", "stable", "care", "unknown"].map((k) => ({ key: k, count: items.filter((i) => i.segment === k).length, customers: items.filter((i) => i.segment === k).map((i) => i.company) }));
  const cases = all(ctx, "SELECT case_no, customer_id, created, loan_status, acct_status FROM sme_cases ORDER BY id").map((c) => ({
    case_no: c.case_no, customer_id: c.customer_id, company: items.find((i) => i.customer_id === c.customer_id)?.company ?? c.customer_id,
    days: c.created ? Math.max(0, daysBetween(String(c.created).slice(0, 10), T)) : 0, status: c.loan_status ?? c.acct_status ?? "open" }));
  const pendingReviews = Number((one(ctx, "SELECT count(*) AS n FROM change_requests WHERE status='pending'") as Row | null)?.n ?? 0);
  const todos = [
    ...(pendingReviews ? [{ zh: `待核准案件 ${pendingReviews} 件`, en: `${pendingReviews} case(s) awaiting approval`, n: pendingReviews }] : []),
    ...items.filter((i) => i.segment === "growth" && i.nba).map((i) => ({ zh: `${String(i.company)}：${String((i.nba as Row).zh)}`, en: `${String(i.company)}: ${String((i.nba as Row).en)}`, due: (i.nba as Row).due })),
    ...items.filter((i) => i.segment === "unknown").map((i) => ({ zh: `${String(i.company)}：邀請免費健檢`, en: `${String(i.company)}: invite to the free check-up` })),
  ];
  return { as_of: T, total: items.length, groups, todos, cases, demo: true };
}

// ---------------------------------------------------------------- customer side (no grade, no limit, no JCIC)

function sessionCid(ctx: Ctx, sid: string): string | null {
  const s = loadSession(ctx, sid);
  return s.verified ? s.customer_id : null;
}

/** The SME's digital twin: base 90-day cash line and the line under the customer's own what-if. */
export function twin(db: Db, sid: string, collect = 1, extra = 0, now?: Date): Row {
  const ctx = ctxOf(db, now);
  const cid = sessionCid(ctx, sid);
  if (!cid || !one(ctx, "SELECT 1 AS x FROM company_profiles WHERE customer_id=?", cid) || !hasData(ctx, cid)) return { error: "NEEDS_CONSENT" };
  const ck = computeCheckup(ctx, cid);
  const { start, events } = events90(ctx, cid, ck);
  const c = Math.min(1.5, Math.max(0, Number.isFinite(collect) ? collect : 1));
  const e = Number.isFinite(extra) ? extra : 0;
  const s = e > 0 && e <= 1 ? { collect: c, cost: 1 + e } : { collect: c, extraMonthly: Math.max(0, Math.min(1e8, e)) };
  const b = cashLine(start, events), t = cashLine(start, events, s);
  return { company: ck.company, as_of: today(ctx), horizon: HORIZON, safe_level: SAFE_LEVEL, base: b.points, twin: t.points,
    low: { day: t.low.day, date: addDays(today(ctx), t.low.day), balance: t.low.balance }, breach: t.low.balance < SAFE_LEVEL,
    src: (ck.sources_used as string[]) ?? [], demo: true };
}

/** A/B/C for the SME: the same numbers as the RM portal (same engine and cap), without the limit, grade or income. */
export function customerOptions(db: Db, sid: string, now?: Date): Row {
  const ctx = ctxOf(db, now);
  const cid = sessionCid(ctx, sid);
  if (!cid || !one(ctx, "SELECT 1 AS x FROM company_profiles WHERE customer_id=?", cid) || !hasData(ctx, cid)) return { error: "NEEDS_CONSENT" };
  const ck = computeCheckup(ctx, cid);
  const { start, events } = events90(ctx, cid, ck);
  const cr = creditAssessment(ctx, cid, { audience: "sme" });
  const limit = "error" in cr ? null : Number(cr.suggested_limit);
  const { need: _n, ...sol } = solutionOptions({ low: cashLine(start, events).low.balance, overdue: Number(ck.overdue_total ?? 0), limit });
  return { company: ck.company, ...sol, options: (sol.options as Row[]).map(({ interest_90d: _i, ...o }) => o) };
}
