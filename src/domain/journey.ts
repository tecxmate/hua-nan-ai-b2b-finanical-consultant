// SME acquisition journey: a prospect (C007, not yet a customer, banks at 他行) gets a free AI business check-up,
// a service plan (cash gap → FX remittance → 信保/週轉金 pre-check → 法人開戶 → RM hand-off) and a case tracker.
// Numbers are computed here by deterministic rules, never by the LLM. The AI is 經辦 only: the owner e-signs / 放行s
// in the app, and credit and KYC decisions are staff change requests. Regulatory specifics we could not confirm say 示範.
import type { Ctx, Row } from "./util.ts";
import { addDays, all, daysBetween, fmt0, nowIso, one, pyDumps, pyFloat, run, sixDigits, text, today } from "./util.ts";
import type { Session, Tool } from "./bank.ts";
import { isExternal, maskAcct, needVerified } from "./bank.ts";
import { consentRow, consentValid, grantConsent } from "./consent.ts";
import { registerExecutor } from "./gateway.ts";
import { createChangeRequest } from "./review.ts";
import { approvalTier, creditAssessment, JCIC_SOURCE, memo5p } from "./credit.ts";
import { OTHER_BANK_A_SOURCE } from "./sme.ts";

type A = Record<string, unknown>;

export const PROSPECT_ID = "C007";
export const PROSPECT_PHONE = "0922555777";
export const PROSPECT_BIRTHDAY = "1983-09-17";
export const PROSPECT_OTHER_BANK = "6611-2020-3388";
export const HORIZON_DAYS = 60;
export const NO_ADVICE = "僅提供營運與財務分析，不提供投資建議；本行不代記帳，帳務由貴公司記帳士或會計軟體處理。" +
  "Business and financial analysis only, never investment advice. We read your data; we do not keep your books.";
export const CREDIT_NOTE = "初步評估，非核貸承諾；授信由本行授信專員審核決定，AI 不做授信決定。" +
  "Indicative only, not an offer: a credit officer decides; the AI makes no credit decision.";
/** Plain wording: the same consented data is used for the free check-up AND the bank's credit assessment. No hidden use. */
export const CHECKUP_PURPOSE = "免費企業財務健檢（現金流預測）及本行授信評估";
export const CHECKUP_CONSENT_DAYS = 90;
/** 信保「即時保」(示範, per research): first-time cases up to NT$1M, 95% coverage, same-day approval. */
export const INSTANT_GUARANTEE_CAP = 1_000_000;
export const LOAN_RATE = 0.025; // 示範
export const LOAN_TERM_MONTHS = 36; // 示範
export const MIN_DSCR = 1.25;
export const CIT_RATE = 0.2; // 營所稅 20%
export const VAT_RATE = 0.05;

/** One authorisation on the 經濟部 中小企業融資服務平台 (JCIC Q&A rev. 2026-07-22; 示範): the items the bank may pull. */
export const PLATFORM_SOURCE = "sme_platform";
export const PLATFORM_ITEMS = ["401 營業稅申報（近 12 個月）", "電子發票查核", "前 20 大交易對象發票", "勞保投保人數", "水電費繳納"];
export const PLATFORM_SCOPES = ["401", "einvoice", "top20_invoices", "labor_insurance", "utilities"];
export const PLATFORM_AUTH = "中小企業融資服務平台 資料查詢授權（示範）";

/** Source keys: every number in the check-up and health report names where it came from. Labels live in the UI. */
export const SRC = {
  own: "本行交易", ob: "他行（開放銀行 示範）", einv: "電子發票（融資服務平台 示範）", f401: "401 營業稅申報（融資服務平台 示範）",
  labor: "勞保投保（融資服務平台 示範）", jcic: "聯徵 JCIC（行員查詢，AI 不讀取）", reg: "商工登記公示資料（示範）",
  invoice: "供應商發票（客戶提供）", fx: "本行牌告匯率（示範）", calc: "本行計算（程式，非 AI）",
  bench: "財政部 營利事業各業所得額及同業利潤標準（示範）", stat: "財政部統計處 營業稅 銷售額統計（示範）",
} as const;
export type SrcKey = keyof typeof SRC;
export const SRC_EN: Record<SrcKey, string> = {
  own: "This bank", ob: "Other bank (Open Banking, demo)", einv: "E-invoices (SME financing platform, demo)", f401: "401 VAT returns (platform, demo)",
  labor: "Labour insurance (platform, demo)", jcic: "JCIC (staff only; the AI never reads it)", reg: "Company registry (demo)",
  invoice: "Supplier invoice (from the customer)", fx: "Board FX rate (demo)", calc: "Computed by code, not the AI",
  bench: "MOF industry profit standard (demo)", stat: "MOF VAT sales statistics (demo)",
};
const COUNTRY_EN: Record<string, string> = { 日本: "Japan", 美國: "United States", 中國: "China", 香港: "Hong Kong", 韓國: "Korea", 越南: "Vietnam", 德國: "Germany" };

/** Industry reference table, seeded for the demo (示範). */
export const INDUSTRY: Record<string, { name: string; name_en: string; net_margin: number; growth: number; multiple: [number, number] }> = {
  F102170: { name: "食品什貨批發業", name_en: "food & grocery wholesale", net_margin: 0.04, growth: 0.031, multiple: [0.2, 0.4] },
  F401010: { name: "國際貿易業", name_en: "international trade", net_margin: 0.05, growth: 0.018, multiple: [0.2, 0.5] },
  CB01010: { name: "機械設備製造業", name_en: "machinery manufacturing", net_margin: 0.08, growth: 0.024, multiple: [0.4, 0.8] },
  // For test customers people build themselves (src/domain/custom.ts).
  I301010: { name: "資訊軟體服務業", name_en: "software and IT services", net_margin: 0.1, growth: 0.05, multiple: [0.8, 1.6] },
  JZ99990: { name: "未分類其他服務業", name_en: "other services", net_margin: 0.06, growth: 0.02, multiple: [0.3, 0.6] },
};

export const SCHEMA: string[] = [
  "DROP TABLE IF EXISTS company_profiles", "DROP TABLE IF EXISTS fx_invoices", "DROP TABLE IF EXISTS sme_cases",
  "DROP TABLE IF EXISTS sme_401", "DROP TABLE IF EXISTS einvoice_summary",
  `CREATE TABLE company_profiles (customer_id TEXT PRIMARY KEY, company TEXT, tax_id TEXT, org_type TEXT, founded TEXT,
    capital REAL, representative TEXT, address TEXT, business_items TEXT, employees INTEGER, shareholders TEXT,
    registry TEXT, recurring TEXT, industry_code TEXT, opex_other_monthly REAL, debt_service_monthly REAL)`,
  `CREATE TABLE fx_invoices (id INTEGER PRIMARY KEY, customer_id TEXT, invoice_no TEXT, supplier TEXT, country TEXT,
    currency TEXT, amount REAL, goods TEXT, terms TEXT, shipped TEXT, due TEXT, beneficiary_bank TEXT, swift TEXT,
    beneficiary_account TEXT, customs TEXT, status TEXT)`,
  `CREATE TABLE sme_cases (id INTEGER PRIMARY KEY, case_no TEXT, customer_id TEXT, session TEXT, goal TEXT, checkup TEXT,
    plan_created TEXT, fx TEXT, fx_status TEXT, loan TEXT, loan_status TEXT, loan_cr INTEGER, acct TEXT, acct_status TEXT,
    acct_cr INTEGER, acct_no TEXT, rm_ticket INTEGER, created TEXT, updated TEXT)`,
  // Already-parsed fields of the bi-monthly 401 (營業人銷售額與稅額申報書), as pulled through the platform (示範).
  "CREATE TABLE sme_401 (customer_id TEXT, period TEXT, sales REAL, output_tax REAL, purchases REAL, input_tax REAL)",
  `CREATE TABLE einvoice_summary (customer_id TEXT PRIMARY KEY, months INTEGER, sales_total REAL, cogs_total REAL,
    top_buyer TEXT, top_buyer_share REAL)`,
];

type Recurring = { label: string; amount: number; days: number[] };

export function seed(ctx: Ctx): void {
  run(ctx, "INSERT INTO customers VALUES (?,?,?,?,?,?,?,?,?,?)",
    PROSPECT_ID, "旭日食品貿易有限公司（負責人 陳雅婷）", "A228899001", PROSPECT_PHONE, PROSPECT_BIRTHDAY,
    "yating.chen@sunrise-foods.example.tw", "PROSPECT", "潛在客戶,食品進口,他行往來,新戶",
    pyDumps({ R: 0, F: 0, M: 0 }), "zh-TW");
  run(ctx, "INSERT INTO prefs VALUES (?,?,?,?,?,?,?)", PROSPECT_ID, 0, 0, 0, 0, 0, 0);
  run(ctx, "INSERT INTO accounts VALUES (?,?,?,?,?)", PROSPECT_OTHER_BANK, PROSPECT_ID, "他行活存（開放銀行 第二階段 示範）", "TWD", 1_150_000);
  const T = today(ctx);
  const d = (n: number) => addDays(T, n);
  const inv: [string, string, number, string, string, string][] = [
    ["ar", "美味餐飲集團股份有限公司", 380_000, d(-55), d(-25), "open"],
    ["ar", "港都海產行", 145_000, d(-42), d(-12), "open"],
    ["ar", "好鮮連鎖超市股份有限公司", 260_000, d(-15), d(15), "open"],
    ["ar", "海味日式料理有限公司", 300_000, d(-5), d(40), "open"],
    ["ap", "宏昌包材企業社", 180_000, d(-18), d(12), "open"],
    ["ap", "北極星冷鏈物流有限公司", 95_000, d(-10), d(20), "open"],
    ["ap", "宏昌包材企業社", 150_000, d(-1), d(45), "open"],
  ];
  for (const r of inv) {
    run(ctx, "INSERT INTO invoices (customer_id, kind, counterparty, amount, issued, due, status) VALUES (?,?,?,?,?,?,?)", PROSPECT_ID, ...r);
  }
  run(ctx, `INSERT INTO fx_invoices (customer_id, invoice_no, supplier, country, currency, amount, goods, terms, shipped, due,
    beneficiary_bank, swift, beneficiary_account, customs, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    PROSPECT_ID, "YS-2026-1187", "山田水産株式会社", "日本 JP", "JPY", 3_000_000, "冷凍干貝（北海道產）",
    "T/T 提單日後 45 天（貨到後付款）", d(-17), d(28), "Demo Bank of Hokkaido（示範）", "DEMOJPJT", "0012345678",
    "進口報關：本公司自行報關（進口報單 示範）", "open");
  // 近 6 個月他行往來 (monthly aggregates; only visible under consent)
  for (let m = 6; m >= 1; m--) {
    const ts = `${addDays(T, -30 * m)}T10:00:00`;
    run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
      PROSPECT_OTHER_BANK, ts, 2_000_000 - m * 15_000, "TWD", "月營收入帳（彙總）", "other-bank", "開放銀行 示範");
    run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
      PROSPECT_OTHER_BANK, ts, -1_960_000 + m * 9_000, "TWD", "月支出（薪資、貨款、租金、他行貸款彙總）", "other-bank", "開放銀行 示範");
  }
  // 401: six bi-monthly periods (12 months); input = 70% of sales.
  const periods = ["2025-11/12", "2026-01/02", "2026-03/04", "2026-05/06", "2026-07/08", "2026-09/10"];
  const sales = [3_700_000, 3_800_000, 3_900_000, 4_000_000, 4_200_000, 4_400_000];
  periods.forEach((p, i) => {
    const purch = Math.round(sales[i] * 0.7);
    run(ctx, "INSERT INTO sme_401 VALUES (?,?,?,?,?,?)", PROSPECT_ID, p, sales[i], Math.round(sales[i] * VAT_RATE), purch, Math.round(purch * VAT_RATE));
  });
  run(ctx, "INSERT INTO einvoice_summary VALUES (?,?,?,?,?,?)", PROSPECT_ID, 12, 24_000_000, 16_800_000, "好鮮連鎖超市股份有限公司", 0.22);
  const recurring: Recurring[] = [
    { label: "薪資（18 人）", amount: 420_000, days: [1, 31] },
    { label: "倉庫租金", amount: 120_000, days: [27, 57] },
  ];
  // 商工登記-style public company data (示範, fictional).
  run(ctx, "INSERT INTO company_profiles VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    PROSPECT_ID, "旭日食品貿易有限公司", "90070071", "有限公司", "2016-03-10", 5_000_000, "陳雅婷",
    "新北市板橋區示範路 7 號", pyDumps(["F102170 食品什貨批發業", "F401010 國際貿易業"]), 18,
    pyDumps([{ name: "陳雅婷", role: "董事（代表人）", share: 0.7 }, { name: "林志明", role: "股東", share: 0.3 }]),
    "經濟部商工登記公示資料（示範）", pyDumps(recurring), "F102170", 20_000, 12_000);
  run(ctx, "INSERT INTO company_profiles VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    "C004", "福爾摩沙精密有限公司", "90040044", "有限公司", "2009-08-01", 10_000_000, "王大明",
    "新竹縣竹北市示範路 4 號", pyDumps(["CB01010 機械設備製造業"]), 35,
    pyDumps([{ name: "王大明", role: "董事（代表人）", share: 1 }]), "經濟部商工登記公示資料（示範）",
    pyDumps([]), "CB01010", 50_000, 0); // existing customer: recurring costs are already in our own records
}

// ---------------------------------------------------------------- helpers

const parse = (v: unknown): unknown => {
  if (typeof v !== "string" || !v) return v ?? null;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
};

function profile(ctx: Ctx, cid: string | null): Row | null {
  const r = one(ctx, "SELECT * FROM company_profiles WHERE customer_id=?", cid);
  if (!r) return null;
  return { ...r, business_items: parse(r.business_items), shareholders: parse(r.shareholders), recurring: parse(r.recurring) };
}

function needCompany(ctx: Ctx, s: Session): Row | null {
  const e = needVerified(s);
  if (e) return e;
  if (!profile(ctx, s.customer_id)) return { error: "NOT_BUSINESS_CUSTOMER", message: "企業財務健檢僅適用企業（公司／行號）。This journey is for businesses." };
  return null;
}

function latestCase(ctx: Ctx, cid: string | null): Row | null {
  return one(ctx, "SELECT * FROM sme_cases WHERE customer_id=? ORDER BY id DESC LIMIT 1", cid);
}

function touch(ctx: Ctx, id: unknown, sets: Record<string, unknown>): void {
  const keys = Object.keys(sets);
  run(ctx, `UPDATE sme_cases SET ${keys.map((k) => `${k}=?`).join(", ")}, updated=? WHERE id=?`,
    ...keys.map((k) => { const v = sets[k]; return v !== null && typeof v === "object" ? pyDumps(v) : v; }), nowIso(ctx), id);
}

function boardSell(ctx: Ctx, currency: string): number | null {
  const r = one(ctx, "SELECT spot_sell FROM fx WHERE currency=?", currency);
  return r && r.spot_sell != null ? Number(r.spot_sell) : null;
}

/** Latest approval card for this customer and action, with an effective status (an unexpired pending card counts). */
function latestApproval(ctx: Ctx, cid: string | null, action: string): Row | null {
  const r = one(ctx, "SELECT id, status, expires_at FROM approvals WHERE customer_id=? AND action=? ORDER BY id DESC LIMIT 1", cid, action);
  if (!r) return null;
  const live = r.status === "pending" && String(r.expires_at) > nowIso(ctx);
  return { ...r, live };
}

function crStatus(ctx: Ctx, id: unknown): string | null {
  if (id == null) return null;
  const r = one(ctx, "SELECT status FROM change_requests WHERE id=?", Number(id));
  return r ? String(r.status) : null;
}

// ---------------------------------------------------------------- the check-up (deterministic)

type Ev = { day: number; date: string; label: string; amount: number; kind: string; src: SrcKey };

/** Balance series for a list of events: [{day, balance}] at day 0, each event day, and the horizon. */
function series(start: number, events: Ev[]): Row[] {
  const pts: Row[] = [{ day: 0, balance: start }];
  let bal = start;
  for (const e of [...events].sort((a, b) => a.day - b.day)) {
    bal += e.amount;
    const last = pts[pts.length - 1];
    if (last.day === e.day) last.balance = bal;
    else pts.push({ day: e.day, balance: bal });
  }
  if (pts[pts.length - 1].day !== HORIZON_DAYS) pts.push({ day: HORIZON_DAYS, balance: bal });
  return pts;
}

export function computeCheckup(ctx: Ctx, cid: string | null): Row {
  const p = profile(ctx, cid) as Row;
  const T = today(ctx);
  const okOb = consentValid(ctx, cid, OTHER_BANK_A_SOURCE, "balances");
  const okPlatform = consentValid(ctx, cid, PLATFORM_SOURCE, "einvoice");
  const accts = all(ctx, "SELECT * FROM accounts WHERE customer_id=? AND currency='TWD' ORDER BY no", cid)
    .filter((a) => okOb || !isExternal(a));
  const start = accts.reduce((t, a) => t + Number(a.balance), 0);
  const startSrc: SrcKey[] = [...new Set(accts.map((a): SrcKey => (isExternal(a) ? "ob" : "own")))];
  const events: Ev[] = [];
  const overdue: Row[] = [];
  // Receivables and payables: e-invoices via the platform (a prospect) or our own records (an existing customer).
  const invSrc: SrcKey = viaPlatform(ctx, cid) ? "einv" : "own";
  const invOk = invSrc === "own" || okPlatform;
  for (const r of invOk ? all(ctx, "SELECT * FROM invoices WHERE customer_id=? AND status='open' ORDER BY due", cid) : []) {
    const day = daysBetween(T, String(r.due));
    if (r.kind === "ar" && day < 0) {
      overdue.push({ invoice_id: r.id, counterparty: r.counterparty, amount: r.amount, due: r.due, days_overdue: -day, src: invSrc });
      continue; // not assumed collected
    }
    const dd = Math.max(0, day);
    if (dd > HORIZON_DAYS) continue;
    events.push({ day: dd, date: addDays(T, dd), label: `${r.kind === "ar" ? "應收" : "應付"}｜${String(r.counterparty)}`,
      amount: r.kind === "ar" ? Number(r.amount) : -Number(r.amount), kind: String(r.kind), src: invSrc });
  }
  const fxNeeds: Row[] = [];
  for (const f of all(ctx, "SELECT * FROM fx_invoices WHERE customer_id=? AND status='open' ORDER BY due", cid)) {
    const rate = boardSell(ctx, String(f.currency));
    const twd = rate === null ? null : Math.round(Number(f.amount) * rate);
    const day = Math.max(0, daysBetween(T, String(f.due)));
    fxNeeds.push({ invoice_id: f.id, invoice_no: f.invoice_no, supplier: f.supplier, country: f.country, currency: f.currency,
      amount: f.amount, due: f.due, board_rate_spot_sell: rate, twd_estimate: twd, goods: f.goods, terms: f.terms, src: ["invoice", "fx"] });
    if (twd !== null && day <= HORIZON_DAYS) {
      events.push({ day, date: addDays(T, day), label: `外匯匯出｜${String(f.supplier)} ${String(f.currency)} ${fmt0(Number(f.amount))}`, amount: -twd, kind: "fx", src: "invoice" });
    }
  }
  const recSrc: SrcKey = viaPlatform(ctx, cid) ? "ob" : "own";
  if (recSrc === "own" || okOb) {
    for (const rc of (p.recurring as Recurring[]) ?? []) {
      for (const day of rc.days) if (day <= HORIZON_DAYS) events.push({ day, date: addDays(T, day), label: rc.label, amount: -rc.amount, kind: "recurring", src: recSrc });
    }
  }
  events.sort((a, b) => a.day - b.day || b.amount - a.amount);
  let bal = start;
  let firstNeg: Ev | null = null;
  let minBal = start;
  let minDay = 0;
  const timeline: Row[] = [];
  for (const e of events) {
    bal += e.amount;
    timeline.push({ ...e, balance: bal });
    if (bal < 0 && !firstNeg) firstNeg = e;
    if (bal < minBal) {
      minBal = bal;
      minDay = e.day;
    }
  }
  // Delay scenario: receivables due in the horizon arrive 30 days late (those pushed past day 60 drop out).
  const delayed = events.flatMap((e) => (e.kind === "ar" ? (e.day + 30 <= HORIZON_DAYS ? [{ ...e, day: e.day + 30 }] : []) : [e]));
  const gap = Math.max(0, -minBal);
  const overdueTotal = overdue.reduce((t, x) => t + Number(x.amount), 0);
  const netFlow = events.reduce((t, e) => t + e.amount, 0);
  const burn = Math.max(0, -netFlow) / (HORIZON_DAYS / 30); // average monthly net outflow over the horizon
  const used = new Set<SrcKey>([...startSrc, ...events.map((e) => e.src), ...overdue.map((x) => x.src as SrcKey), ...(fxNeeds.length ? (["fx"] as SrcKey[]) : []), "calc"]);
  return {
    company: p.company, as_of: T, horizon_days: HORIZON_DAYS, start_cash: start,
    sources_used: [...used], source_labels: [...used].map((k) => SRC[k]),
    consents: { other_bank: okOb, sme_platform: okPlatform },
    jcic: "聯徵 JCIC：授權後由行員查詢，AI 不讀取 (staff only)",
    first_negative_day: firstNeg ? firstNeg.day : null, first_negative_date: firstNeg ? firstNeg.date : null,
    first_negative_trigger: firstNeg ? firstNeg.label : null,
    lowest_balance: minBal, lowest_day: minDay, lowest_date: addDays(T, minDay), cash_gap: gap,
    monthly_net_burn: Math.round(burn), runway_months: burn > 0 ? Math.round((start / burn) * 10) / 10 : null,
    overdue_receivables: overdue, overdue_total: overdueTotal,
    fx_needs: fxNeeds, timeline,
    scenarios: { base: series(start, events), delay: series(start, delayed) },
    field_sources: { start_cash: startSrc, receivables_payables: [invSrc], recurring: [recSrc], fx_need: ["invoice", "fx"], cash_gap: ["calc"] },
    assumptions: [
      `起始現金＝經授權之帳戶餘額 NT$${fmt0(start)}（${startSrc.map((k) => SRC[k]).join("、")}）`,
      `應收／應付依${SRC[invSrc]}之到期日；已逾期應收不列入（收回可縮小缺口）`,
      `薪資、租金依${SRC[recSrc]}之固定支出；外幣以${SRC.fx}即期賣出估算`,
      "延遲情境：未逾期應收延後 30 天入帳",
    ],
    computed_by: "deterministic rules in code, not the LLM",
    note: NO_ADVICE,
  };
}

// ---------------------------------------------------------------- business health report (deterministic)

/** Monthly payment of an annuity loan. */
export function annuityPayment(principal: number, annualRate: number, months: number): number {
  const r = annualRate / 12;
  return r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months);
}
/** Principal a monthly payment can carry. */
export function annuityPrincipal(payment: number, annualRate: number, months: number): number {
  const r = annualRate / 12;
  return r === 0 ? payment * months : (payment * (1 - (1 + r) ** -months)) / r;
}
export function dscr(netOperatingCashFlow: number, debtService: number): number | null {
  return debtService > 0 ? Math.round((netOperatingCashFlow / debtService) * 100) / 100 : null;
}

export function healthReport(ctx: Ctx, cid: string | null): Row {
  const p = profile(ctx, cid) as Row;
  if (!consentValid(ctx, cid, PLATFORM_SOURCE, "401")) {
    return { error: "NEEDS_PLATFORM_AUTHORISATION", message: `需先取得「${PLATFORM_AUTH}」：start_business_checkup with consent_confirmed=true.` };
  }
  const rows = all(ctx, "SELECT * FROM sme_401 WHERE customer_id=? ORDER BY period", cid);
  const ei = one(ctx, "SELECT * FROM einvoice_summary WHERE customer_id=?", cid);
  if (!rows.length || !ei) return { error: "NO_PLATFORM_DATA", message: "融資服務平台查無 401／電子發票資料（示範）。" };
  const revenue = rows.reduce((t, r) => t + Number(r.sales), 0);
  const first = Number(rows[0].sales), last = Number(rows[rows.length - 1].sales);
  const growth = first > 0 ? last / first - 1 : 0;
  const sales = Number(ei.sales_total), cogs = Number(ei.cogs_total);
  const gross = sales - cogs;
  const rec = ((p.recurring as Recurring[]) ?? []).reduce((t, r) => t + r.amount, 0); // per month
  const opexAnnual = (rec + Number(p.opex_other_monthly ?? 0)) * 12;
  const profit = gross - opexAnnual;
  const r1 = (x: number) => Math.round(x * 1000) / 1000;
  const grossMargin = r1(gross / sales), netMargin = r1(profit / sales);
  // Ability to pay
  const nocfMonthly = Math.round(profit / 12); // no D&A data for a trading firm (示範 simplification)
  const debt = Number(p.debt_service_monthly ?? 0);
  const dscrNow = dscr(nocfMonthly, debt);
  const maxNewPayment = Math.max(0, Math.floor(nocfMonthly / MIN_DSCR - debt));
  const affordable = Math.floor(annuityPrincipal(maxNewPayment, LOAN_RATE, LOAN_TERM_MONTHS) / 10_000) * 10_000;
  // Tax
  const lastP = rows[rows.length - 1];
  const vatLast = Number(lastP.output_tax) - Number(lastP.input_tax);
  const vatYear = rows.reduce((t, r) => t + Number(r.output_tax) - Number(r.input_tax), 0);
  const cit = Math.round(Math.max(0, profit) * CIT_RATE);
  // Runway (ties to the check-up's 60-day forecast)
  const ck = computeCheckup(ctx, cid);
  // Industry
  const code = String(p.industry_code ?? "");
  const ind = INDUSTRY[code];
  const val = ind ? [Math.round(revenue * ind.multiple[0]), Math.round(revenue * ind.multiple[1])] : null;
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const rowsOut: Row[] = [
    { key: "financials", label_zh: "財務摘要", label_en: "Financial summary",
      value: { revenue_12m: revenue, growth: r1(growth), gross_margin: grossMargin, net_margin: netMargin,
        periods: rows.map((r) => ({ period: r.period, sales: r.sales })) },
      text_zh: `近 12 個月營收 NT$${fmt0(revenue)}，近 6 期成長 ${pct(growth)}；毛利率 ${pct(grossMargin)}、淨利率約 ${pct(netMargin)}。`,
      text_en: `Revenue NT$${fmt0(revenue)} over 12 months, up ${pct(growth)} across six periods; gross margin ${pct(grossMargin)}, net margin about ${pct(netMargin)}.`,
      src: ["f401", "einv", "ob"] },
    { key: "ability_to_pay", label_zh: "還款能力", label_en: "Ability to pay",
      value: { dscr: dscrNow, nocf_monthly: nocfMonthly, debt_service_monthly: debt, max_new_payment: maxNewPayment,
        affordable_loan: affordable, rate: LOAN_RATE, term_months: LOAN_TERM_MONTHS, min_dscr: MIN_DSCR },
      text_zh: `DSCR ${dscrNow ?? "—"}；維持 DSCR ≥ ${MIN_DSCR}，每月可再負擔約 NT$${fmt0(maxNewPayment)}，約可承作 NT$${fmt0(affordable)}（年利率 ${LOAN_RATE * 100}%、${LOAN_TERM_MONTHS} 期，示範）。僅為預審，授信由本行決定。`,
      text_en: `DSCR ${dscrNow ?? "—"}. Keeping DSCR ≥ ${MIN_DSCR}, about NT$${fmt0(maxNewPayment)} a month more is affordable, roughly NT$${fmt0(affordable)} of loan (${LOAN_RATE * 100}%, ${LOAN_TERM_MONTHS} months, demo). A pre-check only; the bank decides.`,
      src: ["einv", "ob", "calc"] },
    { key: "tax", label_zh: "稅務", label_en: "Tax",
      value: { vat_last_period: vatLast, vat_period: lastP.period, vat_12m: vatYear, cit_estimate: cit, cit_rate: CIT_RATE },
      text_zh: `最近一期（${String(lastP.period)}）應納營業稅 NT$${fmt0(vatLast)}；營所稅估算 NT$${fmt0(cit)}（20%，估算（示範），請與記帳士確認）。`,
      text_en: `VAT payable for ${String(lastP.period)}: NT$${fmt0(vatLast)}. Estimated income tax NT$${fmt0(cit)} (20%; a demo estimate, check with your accountant).`,
      src: ["f401", "calc"] },
    { key: "runway", label_zh: "現金跑道", label_en: "Runway",
      value: { runway_months: ck.runway_months, monthly_net_burn: ck.monthly_net_burn, first_negative_date: ck.first_negative_date, cash: ck.start_cash },
      text_zh: ck.first_negative_date
        ? `平均每月淨流出 NT$${fmt0(Number(ck.monthly_net_burn))}，現金約可支撐 ${String(ck.runway_months ?? "—")} 個月；但 ${String(ck.first_negative_date)} 付外幣貨款當天即轉負。`
        : Number(ck.monthly_net_burn) > 0 ? `平均每月淨流出 NT$${fmt0(Number(ck.monthly_net_burn))}，現金約可支撐 ${String(ck.runway_months ?? "—")} 個月；未來 60 天不會轉負。` : "每月現金淨流入，未來 60 天不會轉負。",
      text_en: ck.first_negative_date
        ? `Average net outflow NT$${fmt0(Number(ck.monthly_net_burn))} a month: about ${String(ck.runway_months ?? "—")} months of cash, but the balance turns negative on ${String(ck.first_negative_date)}, the day the foreign invoice is paid.`
        : Number(ck.monthly_net_burn) > 0 ? `Average net outflow NT$${fmt0(Number(ck.monthly_net_burn))} a month: about ${String(ck.runway_months ?? "—")} months of cash; no negative day in the next 60 days.` : "Cash flows in each month; no negative day in the next 60 days.",
      src: ["ob", "einv", "invoice", "calc"] },
    { key: "benchmark", label_zh: "同業比較", label_en: "Industry benchmark",
      value: ind ? { industry_code: code, industry: ind.name, net_margin: netMargin, industry_net_margin: ind.net_margin, industry_growth: ind.growth } : null,
      text_zh: ind ? `淨利率 ${pct(netMargin)}，低於${ind.name}同業利潤標準 ${pct(ind.net_margin)}；同業銷售額年增 ${pct(ind.growth)}。` : "查無同業資料。",
      text_en: ind ? `Net margin ${pct(netMargin)} vs the ${ind.name_en} benchmark of ${pct(ind.net_margin)}; industry sales grew ${pct(ind.growth)} a year.` : "No industry data.",
      src: ["bench", "stat"] },
    { key: "valuation", label_zh: "估值參考", label_en: "Indicative valuation",
      value: val ? { low: val[0], high: val[1], multiple: ind?.multiple } : null,
      text_zh: val ? `營收 × ${ind?.multiple[0]}–${ind?.multiple[1]} 倍：NT$${fmt0(val[0])}–${fmt0(val[1])}。僅供融資討論參考，非鑑價或投資建議。` : "—",
      text_en: val ? `Revenue × ${ind?.multiple[0]}–${ind?.multiple[1]}: NT$${fmt0(val[0])}–${fmt0(val[1])}. For financing discussions only; not a valuation or investment advice.` : "—",
      src: ["f401", "bench"] },
  ];
  return { company: p.company, as_of: today(ctx), rows: rowsOut, profit_estimate: profit,
    sources_used: [...new Set(rowsOut.flatMap((r) => r.src as string[]))], jcic: "聯徵 JCIC 由行員查詢，未納入本報告",
    note: NO_ADVICE, computed_by: "deterministic rules in code, not the LLM" };
}

// ---------------------------------------------------------------- case view (derived on every read)

export const STEP_STATUS_ZH: Record<string, string> = {
  todo: "待辦", in_progress: "進行中", waiting_customer: "進行中", waiting_staff: "銀行審核中", done: "完成", blocked: "未通過",
};
export const STEP_STATUS_EN: Record<string, string> = {
  todo: "To do", in_progress: "In progress", waiting_customer: "In progress", waiting_staff: "With the bank", done: "Done", blocked: "Not approved",
};

/** Effective statuses: the stored state, adjusted for live approval cards and staff decisions. */
function effective(ctx: Ctx, c: Row): { fx: string | null; loan: string | null; acct: string | null } {
  const cid = c.customer_id as string;
  let fx = (c.fx_status as string | null) ?? null;
  if (fx === "prepared" && latestApproval(ctx, cid, "prepare_fx_remittance")?.live) fx = "pending_release";
  let loan = (c.loan_status as string | null) ?? null;
  if (loan === "prechecked" && latestApproval(ctx, cid, "apply_sme_loan")?.live) loan = "pending_esign";
  if (loan === "under_review" && crStatus(ctx, c.loan_cr) === "rejected") loan = "declined";
  let acct = (c.acct_status as string | null) ?? null;
  if (acct === "draft" && latestApproval(ctx, cid, "start_corporate_account_opening")?.live) acct = "pending_esign";
  if (acct === "kyc_review" && crStatus(ctx, c.acct_cr) === "rejected") acct = "kyc_rejected";
  return { fx, loan, acct };
}

export function caseView(ctx: Ctx, c: Row): Row {
  const ck = parse(c.checkup) as Row | null;
  const loan = parse(c.loan) as Row | null;
  const st = effective(ctx, c);
  const step = (key: string, zh: string, en: string, status: string, detail: string, next: string, detailEn = "") =>
    ({ key, title_zh: zh, title_en: en, status, status_zh: STEP_STATUS_ZH[status], status_en: STEP_STATUS_EN[status], detail, detail_en: detailEn || detail, next });
  const gapTxt = ck ? (ck.first_negative_date
    ? `${String(ck.first_negative_date)}（第 ${String(ck.first_negative_day)} 天）轉負；最大缺口 NT$${fmt0(Number(ck.cash_gap))}`
    : "未來 60 天現金未轉負") : "";
  const gapEn = ck ? (ck.first_negative_date
    ? `Negative from ${String(ck.first_negative_date)} (day ${String(ck.first_negative_day)}); largest gap NT$${fmt0(Number(ck.cash_gap))}`
    : "Cash stays positive for 60 days") : "";
  // English detail for each Chinese status line (same facts, one language per mode on screen)
  const EN: Record<string, string> = {
    "申報書已預填，待法人開戶後送出放行": "Declaration pre-filled; sent for release after the corporate account opens",
    "待負責人於 App 放行": "Waiting for the owner to release in the app", "已放行，預約於付款日匯出": "Released; scheduled for the payment date",
    "尚未準備": "Not prepared yet", "待負責人電子簽署貸款申請": "Waiting for the owner's e-signature on the loan application",
    "授信專員已核准（示範）": "Approved by the credit officer (demo)",
    "授信專員未核准；客戶經理將說明": "Not approved by the credit officer; the RM will explain", "尚未預審": "Not pre-checked yet",
    "開戶資料已預填，待負責人確認實質受益人": "Account form pre-filled; waiting for the owner to confirm beneficial owners",
    "待負責人電子簽署開戶申請": "Waiting for the owner's e-signature on the account application",
    "法人開戶 KYC 覆核 · 專員 審核中": "KYC officer reviewing the account opening", "開戶審核未通過；客戶經理將聯繫": "Account opening not approved; the RM will contact you",
    "尚未開始": "Not started", "尚未轉介": "Not handed off yet", "尚未健檢": "No check-up yet",
  };
  const en = (zh: string) => EN[zh] ?? (zh.startsWith("預審完成") ? `Pre-check done, suggested NT$${fmt0(Number(loan?.amount ?? 0))}; ${missing} document(s) missing`
    : zh.startsWith("開戶完成") ? `Account opened ${c.acct_no ? maskAcct(String(c.acct_no)) : ""}`.trim()
    : zh.startsWith("已轉介") ? `Handed off, ticket #${String(c.rm_ticket)}; contact within 1 business day` : zh);
  const fxMap: Record<string, [string, string, string]> = {
    prepared: ["in_progress", "申報書已預填，待法人開戶後送出放行", "start_corporate_account_opening"],
    pending_release: ["waiting_customer", "待負責人於 App 放行", "在 App 放行外匯匯款"],
    scheduled: ["done", "已放行，預約於付款日匯出", "—"],
  };
  const fxS = st.fx && fxMap[st.fx] ? fxMap[st.fx] : ["todo", "尚未準備", "prepare_fx_remittance"];
  const missing = loan ? ((loan.documents as Row[]) ?? []).filter((d) => d.status === "missing").length : 0;
  // The customer sees only that the bank is reviewing and how many review steps to expect: never the tier or the grade.
  const crP = c.loan_cr ? parse(one(ctx, "SELECT params FROM change_requests WHERE id=?", c.loan_cr)?.params) as Row | null : null;
  const nSteps = crP && crP.tier ? ((crP.tier as Row).required_signoffs as Row[]).length : 1;
  const nDone = crP && Array.isArray(crP.signoffs) ? (crP.signoffs as Row[]).length : 0;
  const reviewTxt = `銀行審核中（共 ${nSteps} 道審核，已完成 ${Math.min(nDone, nSteps)} 道）`;
  const reviewEn = `With the bank for review (${nSteps} review step${nSteps > 1 ? "s" : ""}, ${Math.min(nDone, nSteps)} done)`;
  EN[reviewTxt] = reviewEn;
  const loanMap: Record<string, [string, string, string]> = {
    prechecked: ["in_progress", `預審完成，建議額度 NT$${fmt0(Number(loan?.amount ?? 0))}；缺件 ${missing} 項`, "apply_sme_loan（本人電子簽署送件）"],
    pending_esign: ["waiting_customer", "待負責人電子簽署貸款申請", "在 App 完成電子簽署"],
    under_review: ["waiting_staff", reviewTxt, "等待授信專員決定"],
    approved: ["done", "授信專員已核准（示範）", "—"],
    declined: ["blocked", "授信專員未核准；客戶經理將說明", "request_rm"],
  };
  const loanS = st.loan && loanMap[st.loan] ? loanMap[st.loan] : ["todo", "尚未預審", "precheck_sme_loan"];
  const acctMap: Record<string, [string, string, string]> = {
    draft: ["waiting_customer", "開戶資料已預填，待負責人確認實質受益人", "start_corporate_account_opening(owner_confirmed=true)"],
    pending_esign: ["waiting_customer", "待負責人電子簽署開戶申請", "在 App 完成電子簽署"],
    kyc_review: ["waiting_staff", "法人開戶 KYC 覆核 · 專員 審核中", "等待開戶審核"],
    opened: ["done", `開戶完成 ${c.acct_no ? maskAcct(String(c.acct_no)) : ""}`.trim(), "—"],
    kyc_rejected: ["blocked", "開戶審核未通過；客戶經理將聯繫", "request_rm"],
  };
  const acctS = st.acct && acctMap[st.acct] ? acctMap[st.acct] : ["todo", "尚未開始", "start_corporate_account_opening"];
  const steps = [
    step("cashflow_gap", "確認現金缺口", "Cash-flow gap confirmed", ck ? "done" : "todo", gapTxt || "尚未健檢", ck ? "—" : "start_business_checkup", gapEn || en("尚未健檢")),
    step("fx_remittance", "外匯匯款準備（申報書預填）", "FX remittance prepared", fxS[0], fxS[1], fxS[2], en(fxS[1])),
    step("loan_precheck", "信保／週轉金 預審", "Guaranteed working-capital loan pre-check", loanS[0], loanS[1], loanS[2], en(loanS[1])),
    step("account_opening", "線上法人開戶", "Online corporate account opening", acctS[0], acctS[1], acctS[2], en(acctS[1])),
    step("rm_handoff", "轉介客戶經理", "Hand-off to a relationship manager", c.rm_ticket ? "done" : "todo",
      c.rm_ticket ? `已轉介，工單 #${String(c.rm_ticket)}；1 個營業日內聯繫` : "尚未轉介", c.rm_ticket ? "—" : "request_rm",
      en(c.rm_ticket ? `已轉介，工單 #${String(c.rm_ticket)}；1 個營業日內聯繫` : "尚未轉介")),
  ];
  // Work order a → d → c → b → e (the FX debit needs the corporate account); prefer a step the customer can act on now.
  const order = ["cashflow_gap", "account_opening", "loan_precheck", "fx_remittance", "rm_handoff"].map((k) => steps.find((x) => x.key === k) as Row);
  const nextStep = order.find((x) => ["todo", "in_progress", "waiting_customer"].includes(String(x.status))) ?? order.find((x) => x.status !== "done");
  const done = steps.filter((x) => x.status === "done").length;
  return {
    case_no: c.case_no, customer_id: c.customer_id, company: ck?.company ?? null, goal: c.goal,
    plan_created: Boolean(c.plan_created), status: done === steps.length ? "completed" : "in_progress",
    status_zh: done === steps.length ? "已完成" : "進行中", progress: `${done}/${steps.length}`, steps,
    next_action: nextStep ? { key: nextStep.key, title_zh: nextStep.title_zh, title_en: nextStep.title_en, next: nextStep.next, status: nextStep.status } : null,
    cash_gap: ck?.cash_gap ?? null, first_negative_date: ck?.first_negative_date ?? null, updated: c.updated,
  };
}

// ---------------------------------------------------------------- tools

function startBusinessCheckup(ctx: Ctx, s: Session, a: A): Row {
  const e = needCompany(ctx, s);
  if (e) return e;
  const cid = s.customer_id;
  const granted: Row[] = [];
  const prospect = viaPlatform(ctx, cid);
  const needOb = !consentValid(ctx, cid, OTHER_BANK_A_SOURCE, "transactions");
  const needPlatform = prospect && !consentValid(ctx, cid, PLATFORM_SOURCE, "einvoice");
  if (needOb || needPlatform) {
    if (a.consent_confirmed !== true) {
      return { status: "NEEDS_CONSENT", needs_consent: true,
        authorisations: [
          ...(needPlatform ? [{ name: PLATFORM_AUTH, items: PLATFORM_ITEMS, signed_with: "工商憑證／金融憑證／負責人自然人憑證（示範）" }] : []),
          ...(needOb ? [{ name: "他行資料（開放銀行 示範）", items: ["帳戶餘額", "近 6 個月往來明細"] }] : []),
        ],
        not_read: ["聯徵 JCIC：僅行員於授權後查詢", "本行不代記帳；帳務仍由記帳士或貴公司軟體處理"],
        purpose: CHECKUP_PURPOSE, validity: `${CHECKUP_CONSENT_DAYS} 天，可隨時撤回`,
        used_for: ["免費企業財務健檢（給貴公司）", "本行授信評估（給本行，用於額度與條件）"],
        en: {
          authorisations: [
            ...(needPlatform ? [{ name: "SME financing platform data authorisation (demo)", items: ["VAT returns 401 (12 months)", "E-invoice check", "Top 20 counterparty invoices", "Labour-insurance headcount", "Utility payments"],
              signed_with: "Business certificate / financial certificate / representative's citizen certificate (demo)" }] : []),
            ...(needOb ? [{ name: "Other-bank data (Open Banking, demo)", items: ["Account balances", "Last 6 months of transactions"] }] : []),
          ],
          not_read: ["JCIC: checked only by staff after your authorisation", "The bank does not keep your books; your accountant or software still does"],
          purpose: "Free business check-up (cash-flow forecast) and the bank's credit assessment",
          validity: `${CHECKUP_CONSENT_DAYS} days, revocable at any time`,
          used_for: ["Free business check-up (for your company)", "The bank's credit assessment (for limits and terms)"],
        },
        message: "需負責人本人同意才能讀取上列資料。請明白告知：這些資料同時用於免費健檢與「本行授信評估」，可隨時撤回。同意後以 consent_confirmed=true 再呼叫。" };
    }
    if (needPlatform) granted.push(grantConsent(ctx, cid, PLATFORM_SOURCE, PLATFORM_SCOPES, `${PLATFORM_AUTH}：${CHECKUP_PURPOSE}`, CHECKUP_CONSENT_DAYS));
    if (needOb) granted.push(grantConsent(ctx, cid, OTHER_BANK_A_SOURCE, ["balances", "transactions"], CHECKUP_PURPOSE, CHECKUP_CONSENT_DAYS));
  }
  const ck = computeCheckup(ctx, cid);
  let c = latestCase(ctx, cid);
  const goal = text(a.goal).trim() || "支付海外供應商貨款並補足現金缺口";
  if (!c || caseView(ctx, c).status === "completed") {
    const { lastId } = run(ctx, "INSERT INTO sme_cases (customer_id, session, goal, created, updated) VALUES (?,?,?,?,?)",
      cid, s.sid, goal, nowIso(ctx), nowIso(ctx));
    run(ctx, "UPDATE sme_cases SET case_no=? WHERE id=?", `SME-${today(ctx).replaceAll("-", "")}-${String(lastId).padStart(3, "0")}`, lastId);
    c = one(ctx, "SELECT * FROM sme_cases WHERE id=?", lastId) as Row;
  }
  touch(ctx, c.id, { checkup: ck });
  const { timeline: _t, scenarios: _s, ...brief } = ck;
  return { case_no: c.case_no, checkup: { ...brief, key_events: (ck.timeline as Row[]).slice(0, 8) },
    consents: granted.length ? granted : activeConsents(ctx, cid),
    next: "business_health_report, then create_service_plan" };
}

function activeConsents(ctx: Ctx, cid: string | null): Row[] {
  return all(ctx, "SELECT * FROM consents WHERE customer_id=? AND revoked IS NULL ORDER BY id", cid).map((r) => consentRow(ctx, r))
    .filter((r) => r.active === true);
}

function businessHealthReport(ctx: Ctx, s: Session): Row {
  const e = needCompany(ctx, s);
  if (e) return e;
  return healthReport(ctx, s.customer_id);
}

function needCase(ctx: Ctx, s: Session): Row {
  const e = needCompany(ctx, s);
  if (e) return e;
  const c = latestCase(ctx, s.customer_id);
  if (!c || !c.checkup) return { error: "NO_CHECKUP", message: "Do the business check-up first: ask the owner to agree to the data use, then start the check-up." };
  return c;
}

function createServicePlan(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  const sets: Record<string, unknown> = { plan_created: nowIso(ctx) };
  if (text(a.goal).trim()) sets.goal = text(a.goal).trim();
  touch(ctx, c.id, sets);
  return { case: caseView(ctx, one(ctx, "SELECT * FROM sme_cases WHERE id=?", c.id) as Row), note: NO_ADVICE };
}

function getServicePlan(ctx: Ctx, s: Session): Row {
  const e = needCompany(ctx, s);
  if (e) return e;
  const c = latestCase(ctx, s.customer_id);
  if (!c) return { status: "NONE", message: "尚無案件。先做免費企業財務健檢 start_business_checkup。" };
  return { case: caseView(ctx, c) };
}

const ACCT_READY = new Set(["kyc_review", "opened"]);

/** 外匯收支或交易申報辦法 thresholds for a company (see docs/research/sme-crossborder-onboarding.md). */
export const FX_RULES = {
  declare_twd: 500_000, // Art. 2: a declaration form from NT$500k
  doc_usd: 1_000_000, // Art. 5: contract/invoice check from US$1M per transaction
  annual_free_usd: 50_000_000, // Art. 4/6: free settlement up to US$50M a year; CBC approval above
  fee_rate: 0.0005, fee_min: 100, fee_max: 800, cable: 300, // 示範 (digital channel)
  cutoff: "15:30",
};

export function fxFees(twd: number): { handling: number; cable: number; total: number } {
  const handling = Math.round(Math.min(FX_RULES.fee_max, Math.max(FX_RULES.fee_min, twd * FX_RULES.fee_rate)));
  return { handling, cable: FX_RULES.cable, total: handling + FX_RULES.cable };
}

/** 外匯收支或交易申報書 fields, pre-filled from the supplier invoice and company data (示範). */
function fxForm(ctx: Ctx, p: Row, f: Row, rate: number | null): Row {
  const twd = rate === null ? null : Math.round(Number(f.amount) * rate);
  const usdRate = boardSell(ctx, "USD");
  const usd = twd !== null && usdRate ? Math.round(twd / usdRate) : null;
  const fees = twd === null ? null : fxFees(twd);
  return {
    form: "外匯收支或交易申報書（結購外匯專用）（示範）",
    申報日期: today(ctx), 申報義務人: p.company, 統一編號: p.tax_id, 負責人: p.representative,
    結購幣別: f.currency, 結購金額: f.amount, 等值新臺幣估算: twd, 約當美元: usd,
    參考匯率: rate === null ? null : `${rate}（本行牌告即期賣出，示範）`,
    匯款性質: "進口貨款（貨品已進口，由付款人報關）", 性質別代碼: "70A",
    性質別依據: `供應商發票 ${String(f.invoice_no)}：${String(f.goods)}；${String(f.terms)}；${String(f.customs ?? "")}；裝船日 ${String(f.shipped)}`,
    受款人: f.supplier, 受款地區國別: f.country, 受款銀行: f.beneficiary_bank, SWIFT: f.swift,
    受款帳號: maskAcct(String(f.beneficiary_account)), 費用負擔: "SHA（各自負擔）", 預定匯出日: f.due,
    門檻檢核: [
      { rule: "外匯收支或交易申報辦法 §2：等值 NT$50 萬以上應填申報書", hit: twd !== null && twd >= FX_RULES.declare_twd },
      { rule: "§5：單筆 US$100 萬以上須檢附交易文件，由行員確認", hit: usd !== null && usd >= FX_RULES.doc_usd },
      { rule: "§4/§6：公司全年累積結購 US$5,000 萬以內免經央行核准（本筆後仍在額度內，示範）", hit: false },
    ],
    手續費估算: fees ? { ...fees, note: "手續費 0.05%（網銀 NT$100–800）＋郵電費 NT$300；國外銀行費用另計（示範）" } : null,
    截止時間: `營業日 ${FX_RULES.cutoff} 前放行當日處理；逾時順延次一營業日（示範）`,
    sources: ["invoice", "reg", "fx", "calc"],
    en: {
      rate: rate === null ? null : `${rate} (board spot selling rate, demo)`,
      purpose: "Import payment (goods imported, cleared by the payer)",
      basis: `Supplier invoice ${String(f.invoice_no)}; shipped ${String(f.shipped)}; terms and customs as on the invoice`,
      country: COUNTRY_EN[String(f.country).split(/\s+/)[0]] ?? (String(f.country).replace(/[\u3400-\u9fff]+\s*/g, "").trim() || String(f.country)),
      thresholds: [
        "FX declaration rules §2: a declaration is required from NT$500k equivalent",
        "§5: from US$1M per transaction, documents are checked by staff",
        "§4/§6: a company may buy up to US$50M a year without central-bank approval (still within it, demo)",
      ],
      cutoff: `Released before ${FX_RULES.cutoff} on a business day: same day; later: next business day (demo)`,
    },
  };
}

function prepareFxRemittance(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  const cid = s.customer_id;
  const id = a.invoice_id == null ? null : Number(a.invoice_id);
  let f = id === null
    ? one(ctx, "SELECT * FROM fx_invoices WHERE customer_id=? AND status='open' ORDER BY due LIMIT 1", cid)
    : one(ctx, "SELECT * FROM fx_invoices WHERE customer_id=? AND id=? AND status='open'", cid, id);
  if (!f) return { error: "NO_OPEN_FX_INVOICE", message: "找不到待付的外幣供應商發票。" };
  if (c.fx_status === "scheduled") return { error: "ALREADY_SCHEDULED", message: "這筆外匯匯款已放行並預約匯出。" };
  const p = profile(ctx, cid) as Row;
  const rate = boardSell(ctx, String(f.currency));
  const { values: ed, differs } = applyEdits({ fx_amount: f.amount, value_date: f.due, payee: f.supplier }, a.edits, {
    fx_amount: { label_zh: "匯出金額", label_en: "Amount", kind: "number", src: "invoice" },
    value_date: { label_zh: "預定匯出日", label_en: "Value date", kind: "date", src: "invoice" },
    payee: { label_zh: "受款人", label_en: "Beneficiary", kind: "text", src: "invoice" },
  });
  if (Object.keys(ed).length) f = { ...f, amount: ed.fx_amount ?? f.amount, due: ed.value_date ?? f.due, supplier: ed.payee ?? f.supplier };
  const form: Row = { ...fxForm(ctx, p, f, rate), 客戶修改: differs };
  const twd = form.等值新臺幣估算 as number | null;
  touch(ctx, c.id, { fx: { invoice_id: f.id, form }, fx_status: "prepared" });
  if (!ACCT_READY.has(String(effective(ctx, c).acct))) {
    return { status: "PREPARED", status_zh: "申報書已預填", form,
      message: "申報書已預填。外匯匯出需從本行法人帳戶扣款：請先完成線上法人開戶（start_corporate_account_opening），再送出放行。" };
  }
  const params = { case_id: c.id, invoice_id: f.id, payee: String(f.supplier), payee_account: String(f.beneficiary_account),
    amount: twd ?? 0, currency: f.currency, fx_amount: f.amount, value_date: f.due };
  return {
    needs: "gateway", action: "prepare_fx_remittance", params,
    card: {
      summary: `外匯匯出 ${String(f.currency)} ${fmt0(Number(f.amount))} → ${String(f.supplier)}（${String(f.country)}）｜約 NT$${fmt0(twd ?? 0)}` +
        `｜性質別 70A 進口貨款｜預約匯出日 ${String(f.due)}`,
      payee_type: null, status_zh: "待放行",
      output: { form, value_date: f.due },
      message: "外匯匯款已由 AI 經辦建立並預填申報書，狀態「待放行」。請負責人在 App 核對申報書與金額後放行；AI 無法放行。",
    },
  };
}

function executeFx(ctx: Ctx, ap: Row): Row {
  const p = (ap.params ?? {}) as Row;
  const c = one(ctx, "SELECT * FROM sme_cases WHERE id=? AND customer_id=?", Number(p.case_id), ap.customer_id as string);
  if (!c) return { error: "CASE_NOT_FOUND" };
  touch(ctx, c.id, { fx_status: "scheduled" });
  return { status: "scheduled", status_zh: "已放行・預約匯出", value_date: p.value_date, currency: p.currency, fx_amount: p.fx_amount,
    message: `已放行：預約於 ${String(p.value_date)} 自本行法人帳戶匯出；扣款日餘額不足將不執行並通知（示範）。` };
}

function loanDocs(ctx: Ctx, cid: string | null, p: Row, acct: string | null): Row[] {
  const platform = consentValid(ctx, cid, PLATFORM_SOURCE, "401");
  const ob = consentValid(ctx, cid, OTHER_BANK_A_SOURCE, "transactions");
  const fx = one(ctx, "SELECT invoice_no, supplier FROM fx_invoices WHERE customer_id=? AND status='open' ORDER BY due LIMIT 1", cid);
  const d = (doc: string, docEn: string, status: "prefilled" | "from_platform" | "from_other_bank" | "missing" | "pending", src: string, srcEn: string) =>
    ({ doc, doc_en: docEn, status, source: src, source_en: srcEn });
  return [
    d("公司變更登記表", "Company registration record", "prefilled", `${SRC.reg}：統編 ${String(p.tax_id)}、設立 ${String(p.founded)}、資本額 NT$${fmt0(Number(p.capital))}`,
      `${SRC_EN.reg}: tax ID ${String(p.tax_id)}, founded ${String(p.founded)}, capital NT$${fmt0(Number(p.capital))}`),
    d("401／403／405 營業稅申報（近 12 個月）", "VAT returns 401/403/405 (12 months)", platform ? "from_platform" : "missing", platform ? SRC.f401 : "需平台授權", platform ? SRC_EN.f401 : "Needs platform authorisation"),
    d("電子發票查核、前 20 大交易對象", "E-invoice check, top 20 counterparties", platform ? "from_platform" : "missing", platform ? SRC.einv : "需平台授權", platform ? SRC_EN.einv : "Needs platform authorisation"),
    d("近 3 個月存摺（往來明細）", "Bank statements (3 months)", ob ? "from_other_bank" : "missing", ob ? SRC.ob : "需他行授權", ob ? SRC_EN.ob : "Needs other-bank authorisation"),
    d("借款用途證明（供應商發票）", "Use-of-funds proof (supplier invoice)", fx ? "prefilled" : "missing", fx ? `${String(fx.supplier)} ${String(fx.invoice_no)}` : "—", fx ? `${String(fx.supplier)} ${String(fx.invoice_no)}` : "—"),
    d("負責人身分證明", "Representative's ID", ACCT_READY.has(String(acct)) ? "prefilled" : "pending", "法人開戶時一併提供", "Provided with the corporate account opening"),
    d("近 3 年財務報表", "Financial statements (3 years)", "missing", "請上傳（記帳士提供）", "Please upload (from your accountant)"),
    d("近 3 年營利事業所得稅結算申報書", "Corporate income tax returns (3 years)", "missing", "請上傳（記帳士提供）", "Please upload (from your accountant)"),
    d("聯徵查詢同意書（公司、負責人、配偶）", "JCIC inquiry consent (company, representative, spouse)", "missing", "電子簽署（行員查詢，AI 不讀取）", "E-sign (staff check it; the AI never reads it)"),
  ];
}

/** 預審 → 文件 → 聯徵＋平台資料 → 徵信 → 核貸 → 信保送保 → 對保 → 撥款, with statuses derived from the loan state. */
export function loanStages(loanStatus: string | null, missing: number): Row[] {
  const S = (key: string, zh: string, en: string, who: string, status: string) => ({ key, title_zh: zh, title_en: en, who, status });
  const st = loanStatus ?? "";
  const after = (s: string[]) => s.includes(st);
  return [
    S("precheck", "預審", "Pre-check", "AI", st ? "done" : "todo"),
    S("documents", "文件", "Documents", "客戶", after(["under_review", "approved"]) ? (missing ? "in_progress" : "done") : st ? "in_progress" : "todo"),
    S("jcic", "聯徵＋平台資料", "JCIC + platform data", "行員", after(["approved"]) ? "done" : after(["under_review"]) ? "waiting_staff" : "todo"),
    S("credit_memo", "徵信（AI 草擬報告）", "Credit memo (AI draft)", "AI → 行員", after(["approved"]) ? "done" : after(["under_review"]) ? "waiting_staff" : "todo"),
    S("approval", "核貸", "Credit decision", "行員", st === "approved" ? "done" : st === "declined" ? "blocked" : after(["under_review"]) ? "waiting_staff" : "todo"),
    S("guarantee", "信保送保（7 個營業日內）", "SMEG filing (within 7 business days)", "行員", st === "approved" ? "in_progress" : "todo"),
    S("signing", "對保（電子簽署）", "Loan signing (e-sign)", "客戶", "todo"),
    S("disbursement", "撥款", "Disbursement", "行員", "todo"),
  ];
}

function precheckSmeLoan(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  const cid = s.customer_id;
  const p = profile(ctx, cid) as Row;
  const ck = parse(c.checkup) as Row;
  const gap = Number(ck.cash_gap ?? 0);
  const hr = healthReport(ctx, cid);
  const atp = "error" in hr ? null : ((hr.rows as Row[]).find((r) => r.key === "ability_to_pay")?.value as Row);
  const gapBased = Math.max(100_000, Math.ceil((gap * 1.2) / 100_000) * 100_000);
  const affordable = atp ? Number(atp.affordable_loan) : null;
  const suggested = Math.min(gapBased, affordable ?? gapBased, INSTANT_GUARANTEE_CAP);
  const asked = a.amount == null ? null : pyFloat(a.amount);
  if (asked !== null && !(asked > 0)) return { error: "BAD_ARGUMENTS", message: "amount must be a positive number" };
  const amount = asked ?? suggested;
  const payment = Math.round(annuityPayment(amount, LOAN_RATE, LOAN_TERM_MONTHS));
  const nocf = atp ? Number(atp.nocf_monthly) : null;
  const debt = atp ? Number(atp.debt_service_monthly) : null;
  const years = daysBetween(String(p.founded), today(ctx)) / 365;
  const dscrAfter = nocf !== null && debt !== null ? dscr(nocf, debt + payment) : null;
  const checks = [
    { item: "中小企業認定（資本額 ≤ NT$1 億 或 員工 < 200 人，示範）", pass: Number(p.capital) <= 100_000_000 || Number(p.employees) < 200,
      detail: `資本額 NT$${fmt0(Number(p.capital))}；員工 ${String(p.employees)} 人`, src: "reg" },
    { item: "設立滿 1 年", pass: years >= 1, detail: `設立 ${String(p.founded)}`, src: "reg" },
    { item: `貸後 DSCR ≥ ${MIN_DSCR}`, pass: dscrAfter === null ? null : dscrAfter >= MIN_DSCR, detail: `貸後 DSCR ${dscrAfter ?? "—"}`, src: "calc" },
    { item: "負責人與企業聯徵信用", pass: null, detail: "授權後由授信專員查詢，AI 不查詢", src: "jcic" },
  ];
  const program = amount <= INSTANT_GUARANTEE_CAP
    ? "信保「即時保」（首次送保 NT$100 萬以內、保證成數 95%、當日核保；示範）"
    : "信保一般送保（示範）";
  const programEn = amount <= INSTANT_GUARANTEE_CAP
    ? "SMEG instant guarantee (first filing up to NT$1M, 95% cover, same-day; demo)"
    : "SMEG standard guarantee (demo)";
  const documents = loanDocs(ctx, cid, p, effective(ctx, c).acct);
  const missing = documents.filter((x) => x.status === "missing").length;
  // One plain line saying which of the three limits set the suggested amount (the full basis stays in `basis`).
  const why = suggested === gapBased
    ? { zh: `現金缺口 NT$${fmt0(gap)} × 1.2（保留安全水位），取整為 NT$${fmt0(suggested)}`, en: `Cash gap NT$${fmt0(gap)} × 1.2 (a safety buffer), rounded to NT$${fmt0(suggested)}` }
    : suggested === affordable
      ? { zh: `依還款能力（DSCR ≥ ${MIN_DSCR}）最多可負擔 NT$${fmt0(suggested)}`, en: `What repayments allow (DSCR ≥ ${MIN_DSCR}): up to NT$${fmt0(suggested)}` }
      : { zh: `信保「即時保」上限 NT$${fmt0(suggested)}`, en: `The SMEG instant-guarantee cap: NT$${fmt0(suggested)}` };
  const loan = { product: "週轉金貸款（信保保證，示範）", amount, suggested_amount: suggested, why_zh: why.zh, why_en: why.en,
    basis: `取低者：現金缺口 NT$${fmt0(gap)} × 1.2（${fmt0(gapBased)}）、DSCR ≥ ${MIN_DSCR} 可負擔額（${affordable === null ? "—" : fmt0(affordable)}）、即時保上限 NT$100 萬`,
    rate: LOAN_RATE, term_months: LOAN_TERM_MONTHS, monthly_payment: payment, dscr_before: atp?.dscr ?? null, dscr_after: dscrAfter,
    program, program_en: programEn, eligibility: checks, documents, stages: loanStages("prechecked", missing), use_of_funds: "支付日本供應商進口貨款及營運週轉", use_of_funds_en: "Pay the Japanese supplier's import invoice and working capital",
    sources: ["calc", "f401", "einv", "ob", "reg"] };
  if (!["under_review", "approved"].includes(String(c.loan_status))) touch(ctx, c.id, { loan, loan_status: "prechecked" });
  return { ...loan, missing: documents.filter((x) => x.status === "missing").map((x) => x.doc), indicative: true, note: CREDIT_NOTE };
}

function applySmeLoan(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  if (c.loan_status === "under_review" || c.loan_status === "approved") return { error: "ALREADY_SUBMITTED", case: caseView(ctx, c) };
  if (c.loan_status !== "prechecked") return { error: "NO_PRECHECK", message: "Run the loan pre-check first." };
  const loan = parse(c.loan) as Row;
  const amount = a.amount == null ? Number(loan.amount) : pyFloat(a.amount);
  if (amount === null || !(amount > 0)) return { error: "BAD_ARGUMENTS", message: "amount must be a positive number" };
  const p = profile(ctx, s.customer_id) as Row;
  const missing = ((loan.documents as Row[]) ?? []).filter((x) => x.status === "missing").map((x) => String(x.doc));
  const { values: ed, differs } = applyEdits({ use_of_funds: loan.use_of_funds, term_months: loan.term_months }, a.edits, {
    use_of_funds: { label_zh: "借款用途", label_en: "Use of funds", kind: "text", src: "precheck" },
    term_months: { label_zh: "期數", label_en: "Term (months)", kind: "number", src: "precheck" },
  });
  if (Object.keys(ed).length || differs.length) touch(ctx, c.id, { loan: { ...loan, ...ed, differs } });
  const params = { case_id: c.id, payee: "華南銀行 授信審核", amount };
  return {
    needs: "gateway", action: "apply_sme_loan", params,
    card: {
      summary: `週轉金貸款申請（信保，示範）${String(p.company)} NT$${fmt0(amount)}｜案件 ${String(c.case_no)}｜本人電子簽署（含聯徵查詢同意）`,
      payee_type: null, status_zh: "待本人電子簽署",
      output: { amount, missing_documents: missing, note: CREDIT_NOTE },
      message: "貸款申請已預填，請負責人於 App 以交易確認碼完成電子簽署（含聯徵查詢同意）；簽署後由授信專員查詢聯徵並審核。AI 無法簽署，也不做授信決定。",
    },
  };
}

/** The AI-drafted 徵信摘要 the credit officer accepts or edits. Built from the consented data, deterministically. */
function creditMemo(ctx: Ctx, c: Row, amount: number): string {
  const ck = parse(c.checkup) as Row;
  const hr = healthReport(ctx, c.customer_id as string);
  const v = (k: string) => ("error" in hr ? null : ((hr.rows as Row[]).find((r) => r.key === k)?.value as Row | null));
  const fin = v("financials"), atp = v("ability_to_pay"), bm = v("benchmark");
  const loan = parse(c.loan) as Row;
  const missing = ((loan?.documents as Row[]) ?? []).filter((x) => x.status === "missing").map((x) => String(x.doc));
  const pct = (x: unknown) => (x == null ? "—" : `${(Number(x) * 100).toFixed(1)}%`);
  return [
    `【AI 草擬徵信摘要，請行員核閱修改】${String(ck.company)}（案件 ${String(c.case_no)}）`,
    `申貸：週轉金 NT$${fmt0(amount)}，${LOAN_TERM_MONTHS} 期，信保即時保（示範）；用途：支付日本供應商進口貨款。`,
    fin ? `營收：近 12 月 NT$${fmt0(Number(fin.revenue_12m))}（401），成長 ${pct(fin.growth)}；毛利率 ${pct(fin.gross_margin)}、淨利率 ${pct(fin.net_margin)}（電子發票、他行）。` : "營收：無平台資料。",
    atp ? `還款能力：DSCR ${String(atp.dscr)}，貸後約 ${String(loan?.dscr_after ?? "—")}（門檻 ${MIN_DSCR}）。` : "",
    `現金流：${String(ck.first_negative_date ?? "—")} 轉負，最大缺口 NT$${fmt0(Number(ck.cash_gap))}；逾期應收 NT$${fmt0(Number(ck.overdue_total))}。`,
    bm ? `同業：淨利率低於同業標準 ${pct(bm.industry_net_margin)}（示範）。` : "",
    `待辦：聯徵查詢（公司、負責人、配偶）；缺件：${missing.join("、") || "無"}。`,
  ].filter(Boolean).join("\n");
}

/** Bank-side credit view for the officer's review item (grade, limit, rate band, products). Staff route only. */
function creditBrief(ctx: Ctx, cid: string): Row {
  const a = creditAssessment(ctx, cid);
  if ("error" in a) return {};
  return { 評等: `${String(a.grade)}（${String(a.score)} 分，示範）`, 建議額度: `NT$${fmt0(Number(a.suggested_limit))}`, 利率區間: String(a.rate_band),
    建議產品: (a.products as Row[]).filter((p) => p.fit).map((p) => String(p.product)).join("、") || "—",
    貸後警示: (a.alerts as Row[]).map((x) => String(x.zh)).join("；") };
}

function executeLoanEsign(ctx: Ctx, ap: Row): Row {
  const p = (ap.params ?? {}) as Row;
  const c = one(ctx, "SELECT * FROM sme_cases WHERE id=? AND customer_id=?", Number(p.case_id), ap.customer_id as string);
  if (!c || c.loan_status !== "prechecked") return { error: "NO_PRECHECK" };
  const loan: Row = { ...(parse(c.loan) as Row), amount: Number(p.amount) };
  const missing = ((loan.documents as Row[]) ?? []).filter((x) => x.status === "missing").map((x) => String(x.doc));
  const ck = parse(c.checkup) as Row;
  // The loan e-sign includes the separate credit-inquiry (聯徵) consent: only now may credit review read the bureau.
  grantConsent(ctx, ap.customer_id as string, JCIC_SOURCE, ["credit_report"], "授信審查（聯徵查詢：公司、負責人、配偶）", 180);
  const memo = creditMemo(ctx, c, Number(p.amount));
  // 分層核決權限 (示範): the tier fixes how many people must sign before the loan executes.
  const a = creditAssessment(ctx, ap.customer_id as string);
  const tier = "error" in a ? approvalTier(Number(p.amount), "E", 0)
    : approvalTier(Number(p.amount), String(a.grade), Number(a.suggested_limit), ((a.tier as Row).flags as string[]) ?? [], Number(p.amount) <= INSTANT_GUARANTEE_CAP);
  const memo_5p = !("error" in a) && tier.memo_5p ? memo5p(a, Number(p.amount), "支付日本供應商進口貨款及營運週轉") : null;
  const crId = createChangeRequest(ctx, {
    session: String(ap.session), customer_id: ap.customer_id as string, action: "sme_credit_review",
    params: { case_id: c.id, amount: Number(p.amount), credit_memo: memo, tier, signoffs: [], ...(memo_5p ? { memo_5p } : {}),
      ...(((loan.differs as Row[]) ?? []).length ? { differs: loan.differs } : {}) },
    summary: `授信審核 · 專員｜${String(ck.company)} 週轉金（信保，示範）NT$${fmt0(Number(p.amount))}｜案件 ${String(c.case_no)}` +
      `｜現金缺口 NT$${fmt0(Number(ck.cash_gap))}（${String(ck.first_negative_date)} 轉負）｜缺件：${missing.join("、") || "無"}`,
    before: { status: "授信審核中" }, after: { status: "核准（由專員決定）", 徵信摘要: "AI 草擬，行員核閱", ...creditBrief(ctx, ap.customer_id as string) }, source: "staff_required",
  });
  touch(ctx, c.id, { loan: { ...loan, stages: loanStages("under_review", missing.length) }, loan_status: "under_review", loan_cr: crId });
  return { status: "under_review", status_zh: "授信審核中", change_request_id: crId, queue: "授信審核 · 專員",
    message: "已完成本人電子簽署，送授信專員查詢聯徵並審核；AI 已草擬徵信摘要供專員核閱。結果會通知您。" };
}

/** Staff (授信專員) approved the credit request, possibly after editing the amount or the memo. The decision is theirs. */
export function creditApprove(ctx: Ctx, params: Row, customerId: string | null): Row {
  const c = one(ctx, "SELECT * FROM sme_cases WHERE id=? AND customer_id=?", Number(params.case_id), customerId);
  if (!c || c.loan_status !== "under_review") return { error: "LOAN_NOT_UNDER_REVIEW" };
  const amount = pyFloat(params.amount);
  if (amount === null || !(amount > 0)) return { error: "BAD_AMOUNT" };
  const loan = parse(c.loan) as Row;
  touch(ctx, c.id, { loan_status: "approved", loan: { ...loan, amount, approved_amount: amount, credit_memo: String(params.credit_memo ?? ""),
    stages: loanStages("approved", 0) } });
  return { status: "approved", status_zh: "授信專員已核准（示範）", case_no: c.case_no, amount,
    next: "信保送保（7 個營業日內）→ 對保（電子簽署）→ 撥款", note: "撥款前仍需補齊缺件並完成對保（示範）。" };
}

function ubos(p: Row): Row[] {
  return ((p.shareholders as Row[]) ?? []).filter((x) => Number(x.share) >= 0.25)
    .map((x) => ({ name: x.name, role: x.role, share: `${Math.round(Number(x.share) * 100)}%`, basis: "直接持股 ≥ 25%（示範）" }));
}

/** The customer's edits to a pre-filled form. Only the listed fields; strings are trimmed and capped; numbers parsed.
 *  Returns what differs from the source (registry, invoice, pre-check): the officer sees it as evidence. */
type EditSpec = Record<string, { label_zh: string; label_en: string; kind: "text" | "number" | "date"; src: string }>;
function applyEdits(source: Row, raw: unknown, spec: EditSpec): { values: Row; differs: Row[] } {
  const e = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Row) : {};
  const values: Row = {};
  const differs: Row[] = [];
  for (const [k, f] of Object.entries(spec)) {
    if (!(k in e) || e[k] == null || e[k] === "") continue;
    let v: unknown = e[k];
    if (f.kind === "number") { const n = pyFloat(String(v).replace(/[^\d.]/g, "")); if (n === null || !(n >= 0)) continue; v = n; }
    else if (f.kind === "date") { const t = String(v).trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) continue; v = t; }
    else v = String(v).trim().slice(0, 120);
    values[k] = v;
    if (String(v) !== String(source[k] ?? "")) {
      differs.push({ field: k, label_zh: f.label_zh, label_en: f.label_en, source: source[k] ?? null, customer: v, src: f.src });
    }
  }
  return { values, differs };
}
const ACCT_EDITS: EditSpec = {
  company: { label_zh: "公司名稱", label_en: "Company", kind: "text", src: "registry" },
  founded: { label_zh: "設立日期", label_en: "Established", kind: "date", src: "registry" },
  capital: { label_zh: "資本額", label_en: "Capital", kind: "number", src: "registry" },
  address: { label_zh: "登記地址", label_en: "Registered address", kind: "text", src: "registry" },
  representative: { label_zh: "負責人", label_en: "Representative", kind: "text", src: "registry" },
};
/** Beneficial owners as the customer edited them: name, share (%), role; at most 10 rows. */
function ownerEdits(raw: unknown): Row[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, 10).map((o) => (o && typeof o === "object" ? o as Row : {}))
    .map((o) => ({ name: String(o.name ?? "").trim().slice(0, 40), share: `${Math.max(0, Math.min(100, Math.round(Number(String(o.share ?? "").replace(/[^\d.]/g, "")) || 0)))}%`,
      role: String(o.role ?? "").trim().slice(0, 40), basis: "客戶填寫" }))
    .filter((o) => o.name);
}

function startCorporateAccountOpening(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  if (ACCT_READY.has(String(c.acct_status))) return { error: "ALREADY_SUBMITTED", case: caseView(ctx, c) };
  const p = profile(ctx, s.customer_id) as Row;
  // The customer may correct any pre-filled value; what differs from the registry goes to the KYC officer as evidence.
  const reg = { company: p.company, founded: p.founded, capital: p.capital, address: p.address, representative: p.representative };
  const { values: ed, differs } = applyEdits(reg, a.edits, ACCT_EDITS);
  const owners = ownerEdits(a.edits && typeof a.edits === "object" ? (a.edits as Row).owners : null);
  const regOwners = ubos(p);
  if (owners && JSON.stringify(owners.map((o) => [o.name, o.share])) !== JSON.stringify(regOwners.map((o) => [o.name, o.share]))) {
    differs.push({ field: "owners", label_zh: "實質受益人", label_en: "Beneficial owners", source: regOwners.map((o) => `${String(o.name)} ${String(o.share)}`).join("、"),
      customer: owners.map((o) => `${o.name} ${o.share}`).join("、"), src: "registry" });
  }
  const form = {
    form: "法人線上開戶申請", 公司名稱: ed.company ?? p.company, 統一編號: p.tax_id, 組織類型: p.org_type, 設立日期: ed.founded ?? p.founded,
    資本額: ed.capital ?? p.capital, 登記地址: ed.address ?? p.address, 營業項目: p.business_items, 資料來源: p.registry,
    負責人: { name: ed.representative ?? p.representative, verified: "簡訊 OTP（正式流程另以自然人憑證或他行帳戶驗證）" },
    實質受益人: owners ?? regOwners, 帳戶: "新臺幣活期存款（營運帳戶）＋外匯存款", 用途: "營運收付、進口貨款匯出",
    registry: { ...reg, owners: regOwners }, 客戶修改: differs,
  };
  if (a.owner_confirmed !== true) {
    if (!c.acct_status) touch(ctx, c.id, { acct: form, acct_status: "draft" });
    return { status: "NEEDS_OWNER_CONFIRMATION", form,
      message: "開戶資料已由商工登記與他行資料預填。請負責人確認「負責人」與「實質受益人」正確，確認後以 owner_confirmed=true 再呼叫。" };
  }
  touch(ctx, c.id, { acct: form, acct_status: "draft" });
  const params = { case_id: c.id, payee: "華南銀行 法人開戶（示範）", tax_id: p.tax_id };
  return {
    needs: "gateway", action: "start_corporate_account_opening", params,
    card: {
      summary: `法人開戶申請 ${String(p.company)}（統編 ${String(p.tax_id)}）｜負責人 ${String(p.representative)}｜實質受益人 ` +
        `${ubos(p).map((x) => `${String(x.name)} ${String(x.share)}`).join("、")}｜本人電子簽署`,
      payee_type: null, status_zh: "待本人電子簽署", output: { form },
      message: "法人開戶申請已建立，請負責人於 App 以交易確認碼完成電子簽署；簽署後由開戶專員完成 KYC 覆核。AI 無法簽署。",
    },
  };
}

function executeAcctEsign(ctx: Ctx, ap: Row): Row {
  const p = (ap.params ?? {}) as Row;
  const c = one(ctx, "SELECT * FROM sme_cases WHERE id=? AND customer_id=?", Number(p.case_id), ap.customer_id as string);
  if (!c || c.acct_status !== "draft") return { error: "NO_DRAFT_APPLICATION" };
  const form = parse(c.acct) as Row;
  const crId = createChangeRequest(ctx, {
    session: String(ap.session), customer_id: ap.customer_id as string, action: "corporate_kyc_review",
    params: { case_id: c.id, differs: form.客戶修改 ?? [] }, summary: `法人開戶 KYC 覆核 · 專員｜${String(form.公司名稱)}（統編 ${String(form.統一編號)}）｜案件 ${String(c.case_no)}` +
      `${((form.客戶修改 as Row[]) ?? []).length ? `｜客戶修改 ${((form.客戶修改 as Row[]) ?? []).map((d) => String(d.label_zh)).join("、")}` : ""}`,
    before: { status: "審核中" }, after: { status: "開戶完成", 實質受益人: form.實質受益人 }, source: "staff_required",
  });
  touch(ctx, c.id, { acct_status: "kyc_review", acct_cr: crId });
  return { status: "kyc_review", status_zh: "開戶審核中", change_request_id: crId, message: "已完成電子簽署，送開戶專員 KYC 覆核。" };
}

/** Staff completed KYC: the corporate account exists (balance 0) and the prospect is now a customer. */
export function kycApprove(ctx: Ctx, params: Row, customerId: string | null): Row {
  const c = one(ctx, "SELECT * FROM sme_cases WHERE id=? AND customer_id=?", Number(params.case_id), customerId);
  if (!c || c.acct_status !== "kyc_review") return { error: "APPLICATION_NOT_UNDER_REVIEW" };
  const no = `2007-${sixDigits().slice(0, 4)}-${String(c.id).padStart(4, "0")}`;
  run(ctx, "INSERT INTO accounts VALUES (?,?,?,?,?)", no, customerId, "法人營運活存 Corporate operating", "TWD", 0);
  run(ctx, "UPDATE customers SET segment='SME' WHERE id=? AND segment='PROSPECT'", customerId);
  touch(ctx, c.id, { acct_status: "opened", acct_no: no });
  return { status: "opened", status_zh: "開戶完成", account: maskAcct(no), case_no: c.case_no };
}

function requestRm(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  const v = caseView(ctx, c);
  const ck = parse(c.checkup) as Row;
  const fx = (ck.fx_needs as Row[])?.[0];
  const loan = parse(c.loan) as Row | null;
  const lines = [
    `案件 ${String(v.case_no)}｜${String(v.company)}（新戶，原往來他行）`,
    `目標：${String(c.goal)}`,
    `現金：${ck.first_negative_date ? `${String(ck.first_negative_date)} 轉負，最大缺口 NT$${fmt0(Number(ck.cash_gap))}` : "60 天內未轉負"}；逾期應收 NT$${fmt0(Number(ck.overdue_total))}`,
    fx ? `外匯：${String(fx.supplier)} ${String(fx.currency)} ${fmt0(Number(fx.amount))}（約 NT$${fmt0(Number(fx.twd_estimate))}），${String(fx.due)} 到期` : "外匯：無",
    loan ? `授信：建議 NT$${fmt0(Number(loan.amount))}（${String(loan.program)}）；缺件 ${((loan.documents as Row[]) ?? []).filter((x) => x.status === "missing").length} 項` : "授信：未預審",
    `進度：${(v.steps as Row[]).map((x) => `${String(x.title_zh)} ${String(x.status_zh)}`).join("／")}`,
  ];
  if (text(a.note).trim()) lines.push(`客戶備註：${text(a.note).trim()}`);
  const summary = lines.join("\n");
  const { lastId } = run(ctx, "INSERT INTO tickets (customer_id, kind, priority, summary, status, created) VALUES (?,?,?,?,?,?)",
    s.customer_id, "sme_rm_handoff", "high", summary, "queued", nowIso(ctx));
  touch(ctx, c.id, { rm_ticket: lastId });
  return { ticket_id: lastId, queue: "SME 客戶經理（RM）", contact_within: "1 個營業日", case_summary: summary,
    case: caseView(ctx, one(ctx, "SELECT * FROM sme_cases WHERE id=?", c.id) as Row), note: CREDIT_NOTE };
}

export const TOOLS: Record<string, Tool> = {
  start_business_checkup: { fn: startBusinessCheckup, required: [], optional: ["consent_confirmed", "goal"] },
  business_health_report: { fn: (ctx, s) => businessHealthReport(ctx, s), required: [], optional: [] },
  create_service_plan: { fn: createServicePlan, required: [], optional: ["goal"] },
  get_service_plan: { fn: (ctx, s) => getServicePlan(ctx, s), required: [], optional: [] },
  prepare_fx_remittance: { fn: prepareFxRemittance, required: [], optional: ["invoice_id", "edits"] },
  precheck_sme_loan: { fn: precheckSmeLoan, required: [], optional: ["amount"] },
  apply_sme_loan: { fn: applySmeLoan, required: [], optional: ["amount", "edits"] },
  start_corporate_account_opening: { fn: startCorporateAccountOpening, required: [], optional: ["owner_confirmed", "edits"] },
  request_rm: { fn: requestRm, required: [], optional: ["note"] },
};

registerExecutor("prepare_fx_remittance", executeFx);
registerExecutor("apply_sme_loan", executeLoanEsign);
registerExecutor("start_corporate_account_opening", executeAcctEsign);

/** Gateway helper: is the customer's corporate account at least submitted for KYC (so an FX debit can be scheduled)? */
export function accountReady(ctx: Ctx, cid: string | null): boolean {
  const c = latestCase(ctx, cid);
  return Boolean(c && ACCT_READY.has(String(c.acct_status)));
}

/** The case tracker for a session's verified customer (customer app). */
export function caseForCustomer(ctx: Ctx, cid: string | null): Row | null {
  const c = latestCase(ctx, cid);
  return c ? caseView(ctx, c) : null;
}

export function snapshot(ctx: Ctx): Row[] {
  return all(ctx, "SELECT * FROM sme_cases ORDER BY id DESC").map((c) => caseView(ctx, c));
}

/** A prospect whose data comes through the SME financing platform (401 rows exist) rather than our own books. */
function viaPlatform(ctx: Ctx, cid: string | null): boolean {
  return Boolean(one(ctx, "SELECT 1 AS x FROM sme_401 WHERE customer_id=? LIMIT 1", cid));
}

// ---------------------------------------------------------------- 商機 Opportunities (bank side, deterministic, no 聯徵)

/** Opportunity list for the console: SMEs ranked by a deterministic signal, with the suggested product, including the ones
 *  where the answer is 「目前不需新增融資」 (this is not a loan-pushing list). Prospects are analysed only after their own
 *  check-up consent; before that the row is an invitation to the free check-up. Never reads 聯徵 (JCIC firewall). 示範. */
const fmtK = (n: number) => (Math.abs(n) >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : `${Math.round(n / 1000)}k`);
export function opportunities(ctx: Ctx): Row[] {
  const rows: Row[] = [];
  for (const p of all(ctx, "SELECT customer_id, company FROM company_profiles ORDER BY customer_id")) {
    const cid = String(p.customer_id);
    const cust = one(ctx, "SELECT segment, tags FROM customers WHERE id=?", cid);
    const prospect = cust?.segment === "PROSPECT";
    const c = latestCase(ctx, cid);
    // A prospect whose Hua Nan account was opened in this case is a new customer won by the check-up.
    const won = !prospect && String(cust?.tags ?? "").includes("潛在客戶") && c?.acct_status === "opened";
    const base = { customer_id: cid, company: p.company, prospect, won, case_no: c?.case_no ?? null, demo: true };
    if (prospect && !consentValid(ctx, cid, PLATFORM_SOURCE, "einvoice")) {
      const pub = cid === "C008" ? "公開資訊：月營收年增 12.4%（MOPS 示範）" : "潛在客戶：尚未授權資料";
      const pubEn = cid === "C008" ? "Public data: monthly revenue +12.4% YoY (MOPS, demo)" : "Prospect: no data consent yet";
      // A listed prospect has public data: a small preview figure (MOPS monthly revenue YoY) instead of "no data yet".
      const preview = cid === "C008" ? { kind: "public", value: 0.124, label: "營收年增 12.4%", label_en: "Revenue +12.4% YoY" } : null;
      rows.push({ ...base, rank_score: -1, signal: pub, signal_en: pubEn, answer: "邀請免費經營健檢", answer_en: "Invite to free check-up",
        product: "免費 AI 經營健檢", product_en: "Free AI business check-up", action: "invite", bar: null, preview });
      continue;
    }
    const ck = computeCheckup(ctx, cid);
    const gap = Number(ck.cash_gap ?? 0), overdue = Number(ck.overdue_total ?? 0);
    const ar = all(ctx, "SELECT amount FROM invoices WHERE customer_id=? AND kind='ar' AND status='open'", cid).reduce((t, r) => t + Number(r.amount), 0);
    const share = ar > 0 ? overdue / ar : 0;
    const fx = (ck.fx_needs as Row[]).reduce((t, f) => t + Number(f.twd_estimate ?? 0), 0);
    const signals = [
      gap > 0 ? `預估 ${String(ck.first_negative_date)} 現金缺口 NT$${fmt0(gap)}` : null,
      overdue > 0 ? `逾期應收 NT$${fmt0(overdue)}（${Math.round(share * 100)}%）` : null,
      fx > 0 ? `外匯付款需求約 NT$${fmt0(fx)}` : null,
    ].filter(Boolean);
    const signalsEn = [
      gap > 0 ? `Cash gap NT$${fmtK(gap)} from ${String(ck.first_negative_date)}` : null,
      overdue > 0 ? `Overdue receivables NT$${fmtK(overdue)} (${Math.round(share * 100)}%)` : null,
      fx > 0 ? `FX payments about NT$${fmtK(fx)}` : null,
    ].filter(Boolean);
    const [answer, product] = gap > 0 ? ["建議融資", "信保「即時保」／週轉金" + (fx > 0 ? "＋外匯匯款" : "")]
      : share >= 0.25 ? ["目前不需新增融資", "應收帳款管理（承購選配）"] : ["目前不需新增融資", "維持現況，定期健檢"];
    const [answerEn, productEn] = gap > 0 ? ["Financing suggested", "SMEG-guaranteed working capital" + (fx > 0 ? " + FX remittance" : "")]
      : share >= 0.25 ? ["No new financing needed", "Receivables management (factoring optional)"] : ["No new financing needed", "Keep as is; regular check-ups"];
    // The one bar per row: the main signal. Cash gap as a share of monthly revenue (401), else overdue share vs a 30% line.
    const rev12 = all(ctx, "SELECT sales FROM sme_401 WHERE customer_id=?", cid).reduce((t, r) => t + Number(r.sales), 0);
    const monthly = rev12 > 0 ? rev12 / 12 : 0;
    const bar = gap > 0 && monthly > 0
      ? { kind: "gap", value: Math.min(1, gap / monthly), label: `缺口＝月營收 ${Math.round((gap / monthly) * 100)}%`, label_en: `Gap = ${Math.round((gap / monthly) * 100)}% of monthly revenue`,
        // The list shows the amount, which a banker reads first; the bar length stays the share of monthly revenue.
        short: `缺口 ${(gap / 10_000).toFixed(1)} 萬`, short_en: `Gap NT$${fmtK(gap)}` }
      : ar > 0 ? { kind: "overdue", value: Math.min(1, share), marker: 0.3, label: `逾期 ${Math.round(share * 100)}%（警戒 30%）`, label_en: `Overdue ${Math.round(share * 100)}% (alert at 30%)`,
        short: `逾期應收 ${Math.round(share * 100)}%`, short_en: `Overdue AR ${Math.round(share * 100)}%` }
      : null;
    rows.push({ ...base, rank_score: gap + overdue * 0.5 + fx * 0.1, signal: signals.join("；") || "現金流穩定", signal_en: signalsEn.join("; ") || "Stable cash flow",
      answer, answer_en: answerEn, product, product_en: productEn, bar, action: c ? "open_case" : "start_checkup" });
  }
  return rows.sort((a, b) => Number(b.rank_score) - Number(a.rank_score));
}


// ---------------------------------------------------------------- admit anyone: a new customer on the fly (owner rule)

function copyRows(ctx: Ctx, table: string, fromId: string, toId: string, mapRow: (r: Row) => Row = (r) => r, dropId = false): void {
  for (const r0 of all(ctx, `SELECT * FROM ${table} WHERE customer_id=?`, fromId)) {
    const r: Row = { ...mapRow({ ...r0 }), customer_id: toId };
    if (dropId) delete r.id;
    const cols = Object.keys(r);
    run(ctx, `INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`, ...cols.map((c) => r[c]));
  }
}
const rnd4 = () => sixDigits().slice(0, 4);
/** Fictional names for customers created on the fly (all made up; no real company or person). */
const NEW_CO = ["晨光食品貿易", "宏昇國際貿易", "青禾食品", "東昇實業", "嘉禾商行", "富泰貿易", "海川食品", "新禾國際"];
const NEW_PEOPLE = ["陳志明", "林怡君", "黃建宏", "張雅婷", "李俊傑", "王淑芬", "吳承翰", "劉佳穎"];

/** Creates a customer for unknown sign-in details: a business = a copy of 旭日 (C007) so the whole SME journey works;
 *  a person = a copy of 林美玲 (C001)'s accounts and cards. Fictional data, labelled; returns the new customer id. */
export function createCustomerOnTheFly(ctx: Ctx, kind: "business" | "personal", phone: string, birthday: string, taxId: string | null): string {
  const n = Number((one(ctx, "SELECT count(*) AS n FROM customers WHERE id LIKE 'N%'") as Row).n) + 1;
  const id = `N${String(n).padStart(3, "0")}`;
  if (kind === "personal") {
    const src = "C001";
    const c = one(ctx, "SELECT * FROM customers WHERE id=?", src) as Row;
    run(ctx, "INSERT INTO customers VALUES (?,?,?,?,?,?,?,?,?,?)", id, NEW_PEOPLE[(Number(phone.slice(-4)) || 0) % NEW_PEOPLE.length], "Z000000000", phone, birthday,
      `new${n}@example.tw`, "RETAIL", "新客戶（示範複製）", c.rfm, "zh-TW");
    copyRows(ctx, "prefs", src, id);
    copyRows(ctx, "payees", src, id);
    const acctMap: Record<string, string> = {};
    for (const a of all(ctx, "SELECT * FROM accounts WHERE customer_id=?", src)) {
      const no = `1900-${rnd4()}-${String(n).padStart(4, "0")}${Object.keys(acctMap).length}`;
      acctMap[String(a.no)] = no;
      run(ctx, "INSERT INTO accounts VALUES (?,?,?,?,?)", no, id, a.type, a.currency, a.balance);
    }
    for (const t of all(ctx, "SELECT * FROM txns WHERE account_no IN (SELECT no FROM accounts WHERE customer_id=?)", src)) {
      run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo, disputed) VALUES (?,?,?,?,?,?,?,?)",
        acctMap[String(t.account_no)], t.ts, t.amount, t.currency, t.merchant, t.channel, t.memo, t.disputed);
    }
    const cardMap: Record<string, string> = {};
    for (const k of all(ctx, "SELECT * FROM cards WHERE customer_id=?", src)) {
      // Only the last four digits show (4562-****-****-8812): pick four that no card in this bank has yet.
      let no = String(k.no);
      for (let i = 0; i < 50 && one(ctx, "SELECT 1 AS x FROM cards WHERE no=?", no); i++) no = String(k.no).replace(/\d{4}$/, rnd4());
      cardMap[String(k.no)] = no;
      run(ctx, "INSERT INTO cards VALUES (?,?,?,?,?,?,?,?)", no, id, k.product, k.credit_limit, k.status, k.overseas_enabled, k.card_type,
        k.linked_account ? acctMap[String(k.linked_account)] ?? null : null);
    }
    for (const d of all(ctx, "SELECT * FROM deposits WHERE customer_id=?", src)) {
      const cols = Object.keys(d); const r: Row = { ...d, id: `TD-N${n}${rnd4()}`, customer_id: id };
      run(ctx, `INSERT INTO deposits (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`, ...cols.map((k) => r[k]));
    }
    for (const st of all(ctx, "SELECT * FROM statements WHERE customer_id=?", src)) {
      const { lastId } = run(ctx, "INSERT INTO statements (customer_id, card_no, month, statement_date, due_date, total_due, minimum_due, paid, revolving_rate) VALUES (?,?,?,?,?,?,?,?,?)",
        id, cardMap[String(st.card_no)] ?? st.card_no, st.month, st.statement_date, st.due_date, st.total_due, st.minimum_due, st.paid, st.revolving_rate);
      for (const it of all(ctx, "SELECT * FROM statement_items WHERE statement_id=?", st.id)) {
        run(ctx, "INSERT INTO statement_items (statement_id, posted, merchant, amount) VALUES (?,?,?,?)", lastId, it.posted, it.merchant, it.amount);
      }
    }
    return id;
  }
  const src = PROSPECT_ID;
  const tax = taxId && /^\d{8}$/.test(taxId) ? taxId : `99${sixDigits()}`;
  const k = Number(tax.slice(-4)) || 0;
  const company = `${NEW_CO[k % NEW_CO.length]}有限公司`;
  const rep = NEW_PEOPLE[(k >> 2) % NEW_PEOPLE.length];
  run(ctx, "INSERT INTO customers VALUES (?,?,?,?,?,?,?,?,?,?)", id, rep, "Z000000000", phone, birthday,
    `owner${n}@example.tw`, "PROSPECT", "潛在客戶,新客戶（示範複製旭日資料）", pyDumps({ R: 0, F: 0, M: 0 }), "zh-TW");
  copyRows(ctx, "prefs", src, id);
  const ext = `6611-${rnd4()}-${String(n).padStart(4, "0")}`;
  for (const a of all(ctx, "SELECT * FROM accounts WHERE customer_id=?", src)) run(ctx, "INSERT INTO accounts VALUES (?,?,?,?,?)", ext, id, a.type, a.currency, a.balance);
  for (const t of all(ctx, "SELECT * FROM txns WHERE account_no=?", PROSPECT_OTHER_BANK)) {
    run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo, disputed) VALUES (?,?,?,?,?,?,?,?)", ext, t.ts, t.amount, t.currency, t.merchant, t.channel, t.memo, t.disputed);
  }
  copyRows(ctx, "invoices", src, id, (r) => r, true);
  copyRows(ctx, "fx_invoices", src, id, (r) => r, true);
  copyRows(ctx, "sme_401", src, id);
  copyRows(ctx, "einvoice_summary", src, id);
  copyRows(ctx, "credit_bureau", src, id);
  copyRows(ctx, "company_profiles", src, id, (r) => {
    const holders = (() => { try { return JSON.parse(String(r.shareholders ?? "[]")) as Row[]; } catch { return []; } })();
    const others = NEW_PEOPLE.filter((x) => x !== rep);
    const renamed = holders.map((h, i) => ({ ...h, name: i === 0 ? rep : others[(k + i) % others.length] }));
    return { ...r, company, tax_id: tax, representative: rep, shareholders: pyDumps(renamed), registry: "商工登記公示資料（示範）" };
  });
  return id;
}
