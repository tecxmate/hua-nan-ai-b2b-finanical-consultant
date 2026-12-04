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
import { OTHER_BANK_A_SOURCE } from "./sme.ts";

type A = Record<string, unknown>;

export const PROSPECT_ID = "C007";
export const PROSPECT_PHONE = "0922555777";
export const PROSPECT_BIRTHDAY = "1983-09-17";
export const PROSPECT_OTHER_BANK = "6611-2020-3388";
export const HORIZON_DAYS = 60;
export const NO_ADVICE = "僅提供營運與現金流建議，不提供投資建議。Business and cash-flow guidance only, never investment advice.";
export const CREDIT_NOTE = "初步評估，非核貸承諾；授信由本行授信專員審核決定，AI 不做授信決定。" +
  "Indicative only, not an offer: a credit officer decides; the AI makes no credit decision.";
export const CHECKUP_PURPOSE = "免費企業財務健檢（現金流預測）";
export const CHECKUP_CONSENT_DAYS = 90;
/** 即時保 first-time cap per our research (信保, [S]); shown as 示範. */
export const INSTANT_GUARANTEE_CAP = 1_000_000;

export const SCHEMA: string[] = [
  "DROP TABLE IF EXISTS company_profiles", "DROP TABLE IF EXISTS fx_invoices", "DROP TABLE IF EXISTS sme_cases",
  `CREATE TABLE company_profiles (customer_id TEXT PRIMARY KEY, company TEXT, tax_id TEXT, org_type TEXT, founded TEXT,
    capital REAL, representative TEXT, address TEXT, business_items TEXT, employees INTEGER, shareholders TEXT,
    registry TEXT, recurring TEXT)`,
  `CREATE TABLE fx_invoices (id INTEGER PRIMARY KEY, customer_id TEXT, invoice_no TEXT, supplier TEXT, country TEXT,
    currency TEXT, amount REAL, goods TEXT, terms TEXT, shipped TEXT, due TEXT, beneficiary_bank TEXT, swift TEXT,
    beneficiary_account TEXT, status TEXT)`,
  `CREATE TABLE sme_cases (id INTEGER PRIMARY KEY, case_no TEXT, customer_id TEXT, session TEXT, goal TEXT, checkup TEXT,
    plan_created TEXT, fx TEXT, fx_status TEXT, loan TEXT, loan_status TEXT, loan_cr INTEGER, acct TEXT, acct_status TEXT,
    acct_cr INTEGER, acct_no TEXT, rm_ticket INTEGER, created TEXT, updated TEXT)`,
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
    beneficiary_bank, swift, beneficiary_account, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    PROSPECT_ID, "YS-2026-1187", "山田水産株式会社", "日本 JP", "JPY", 3_000_000, "冷凍干貝（北海道產）",
    "T/T 提單日後 45 天（貨到後付款）", d(-17), d(28), "Demo Bank of Hokkaido（示範）", "DEMOJPJT", "0012345678", "open");
  // 近 6 個月他行往來 (monthly aggregates; only visible under consent)
  for (let m = 6; m >= 1; m--) {
    const ts = `${addDays(T, -30 * m)}T10:00:00`;
    run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
      PROSPECT_OTHER_BANK, ts, 1_820_000 - m * 15_000, "TWD", "月營收入帳（彙總）", "other-bank", "開放銀行 示範");
    run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
      PROSPECT_OTHER_BANK, ts, -1_760_000 + m * 9_000, "TWD", "月支出（薪資、貨款、租金彙總）", "other-bank", "開放銀行 示範");
  }
  const recurring: Recurring[] = [
    { label: "薪資（18 人）", amount: 420_000, days: [1, 31] },
    { label: "倉庫租金", amount: 120_000, days: [27, 57] },
  ];
  // 商工登記-style public company data (示範, fictional).
  run(ctx, "INSERT INTO company_profiles VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    PROSPECT_ID, "旭日食品貿易有限公司", "90070071", "有限公司", "2016-03-10", 5_000_000, "陳雅婷",
    "新北市板橋區示範路 7 號（示範）", pyDumps(["F102170 食品什貨批發業", "F401010 國際貿易業"]), 18,
    pyDumps([{ name: "陳雅婷", role: "董事（代表人）", share: 0.7 }, { name: "林志明", role: "股東", share: 0.3 }]),
    "經濟部商工登記公示資料（示範）", pyDumps(recurring));
  run(ctx, "INSERT INTO company_profiles VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    "C004", "福爾摩沙精密有限公司", "90040044", "有限公司", "2009-08-01", 10_000_000, "王大明",
    "新竹縣竹北市示範路 4 號（示範）", pyDumps(["CB01010 機械設備製造業"]), 35,
    pyDumps([{ name: "王大明", role: "董事（代表人）", share: 1 }]), "經濟部商工登記公示資料（示範）",
    pyDumps([{ label: "薪資", amount: 600_000, days: [1, 31] }]));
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

function jpySell(ctx: Ctx, currency: string): number | null {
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

export function computeCheckup(ctx: Ctx, cid: string | null): Row {
  const p = profile(ctx, cid) as Row;
  const T = today(ctx);
  const okConsent = consentValid(ctx, cid, OTHER_BANK_A_SOURCE, "balances");
  const accts = all(ctx, "SELECT * FROM accounts WHERE customer_id=? AND currency='TWD' ORDER BY no", cid)
    .filter((a) => okConsent || !isExternal(a));
  const start = accts.reduce((t, a) => t + Number(a.balance), 0);
  type Ev = { day: number; date: string; label: string; amount: number; kind: string };
  const events: Ev[] = [];
  const overdue: Row[] = [];
  for (const r of all(ctx, "SELECT * FROM invoices WHERE customer_id=? AND status='open' ORDER BY due", cid)) {
    const day = daysBetween(T, String(r.due));
    if (r.kind === "ar" && day < 0) {
      overdue.push({ invoice_id: r.id, counterparty: r.counterparty, amount: r.amount, due: r.due, days_overdue: -day });
      continue; // not assumed collected
    }
    const dd = Math.max(0, day);
    if (dd > HORIZON_DAYS) continue;
    events.push({ day: dd, date: addDays(T, dd), label: `${r.kind === "ar" ? "應收" : "應付"}｜${String(r.counterparty)}`,
      amount: r.kind === "ar" ? Number(r.amount) : -Number(r.amount), kind: String(r.kind) });
  }
  const fxNeeds: Row[] = [];
  for (const f of all(ctx, "SELECT * FROM fx_invoices WHERE customer_id=? AND status='open' ORDER BY due", cid)) {
    const rate = jpySell(ctx, String(f.currency));
    const twd = rate === null ? null : Math.round(Number(f.amount) * rate);
    const day = Math.max(0, daysBetween(T, String(f.due)));
    fxNeeds.push({ invoice_id: f.id, invoice_no: f.invoice_no, supplier: f.supplier, country: f.country, currency: f.currency,
      amount: f.amount, due: f.due, board_rate_spot_sell: rate, twd_estimate: twd, goods: f.goods, terms: f.terms });
    if (twd !== null && day <= HORIZON_DAYS) {
      events.push({ day, date: addDays(T, day), label: `外匯匯出｜${String(f.supplier)} ${String(f.currency)} ${fmt0(Number(f.amount))}`, amount: -twd, kind: "fx" });
    }
  }
  for (const rc of (p.recurring as Recurring[]) ?? []) {
    for (const day of rc.days) if (day <= HORIZON_DAYS) events.push({ day, date: addDays(T, day), label: rc.label, amount: -rc.amount, kind: "recurring" });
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
  const gap = Math.max(0, -minBal);
  const overdueTotal = overdue.reduce((t, x) => t + Number(x.amount), 0);
  return {
    company: p.company, as_of: T, horizon_days: HORIZON_DAYS, start_cash: start,
    sources: okConsent ? ["他行（開放銀行 第二階段 示範）"] : [],
    consent_valid: okConsent,
    first_negative_day: firstNeg ? firstNeg.day : null, first_negative_date: firstNeg ? firstNeg.date : null,
    first_negative_trigger: firstNeg ? firstNeg.label : null,
    lowest_balance: minBal, lowest_day: minDay, lowest_date: addDays(T, minDay), cash_gap: gap,
    overdue_receivables: overdue, overdue_total: overdueTotal,
    fx_needs: fxNeeds, timeline,
    assumptions: [
      `起始現金＝經授權之他行活存餘額 NT$${fmt0(start)}`,
      "應收帳款於到期日入帳；已逾期應收不列入（收回可縮小缺口）",
      "應付帳款、薪資、租金於到期日支出；外幣以今日牌告即期賣出匯率估算（示範）",
    ],
    computed_by: "deterministic rules in code, not the LLM",
    note: NO_ADVICE,
  };
}

// ---------------------------------------------------------------- case view (derived on every read)

export const STEP_STATUS_ZH: Record<string, string> = {
  todo: "待辦", in_progress: "進行中", waiting_customer: "待您確認", waiting_staff: "待行員審核", done: "完成", blocked: "未通過",
};
export const STEP_STATUS_EN: Record<string, string> = {
  todo: "To do", in_progress: "In progress", waiting_customer: "Waiting for you", waiting_staff: "With bank staff", done: "Done", blocked: "Not approved",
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
  const step = (key: string, zh: string, en: string, status: string, detail: string, next: string) =>
    ({ key, title_zh: zh, title_en: en, status, status_zh: STEP_STATUS_ZH[status], status_en: STEP_STATUS_EN[status], detail, next });
  const gapTxt = ck ? (ck.first_negative_date
    ? `${String(ck.first_negative_date)}（第 ${String(ck.first_negative_day)} 天）轉負；最大缺口 NT$${fmt0(Number(ck.cash_gap))}`
    : "未來 60 天現金未轉負") : "";
  const fxMap: Record<string, [string, string, string]> = {
    prepared: ["in_progress", "申報書已預填，待法人開戶後送出放行", "start_corporate_account_opening"],
    pending_release: ["waiting_customer", "待負責人於 App 放行", "在 App 放行外匯匯款"],
    scheduled: ["done", "已放行，預約於付款日匯出", "—"],
  };
  const fxS = st.fx && fxMap[st.fx] ? fxMap[st.fx] : ["todo", "尚未準備", "prepare_fx_remittance"];
  const missing = loan ? ((loan.documents as Row[]) ?? []).filter((d) => d.status === "missing").length : 0;
  const loanMap: Record<string, [string, string, string]> = {
    prechecked: ["in_progress", `預審完成，建議額度 NT$${fmt0(Number(loan?.amount ?? 0))}；缺件 ${missing} 項`, "apply_sme_loan（本人電子簽署送件）"],
    pending_esign: ["waiting_customer", "待負責人電子簽署貸款申請", "在 App 完成電子簽署"],
    under_review: ["waiting_staff", "授信審核 · 專員 審核中", "等待授信專員決定"],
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
    step("cashflow_gap", "確認現金缺口", "Cash-flow gap confirmed", ck ? "done" : "todo", gapTxt || "尚未健檢", ck ? "—" : "start_business_checkup"),
    step("fx_remittance", "外匯匯款準備（申報書預填）", "FX remittance prepared", fxS[0], fxS[1], fxS[2]),
    step("loan_precheck", "信保／週轉金 預審", "Guaranteed working-capital loan pre-check", loanS[0], loanS[1], loanS[2]),
    step("account_opening", "線上法人開戶", "Online corporate account opening", acctS[0], acctS[1], acctS[2]),
    step("rm_handoff", "轉介客戶經理", "Hand-off to a relationship manager", c.rm_ticket ? "done" : "todo",
      c.rm_ticket ? `已轉介，工單 #${String(c.rm_ticket)}；1 個營業日內聯繫` : "尚未轉介", c.rm_ticket ? "—" : "request_rm"),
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
  let consent: Row | null = null;
  if (!consentValid(ctx, cid, OTHER_BANK_A_SOURCE, "transactions")) {
    if (a.consent_confirmed !== true) {
      return { status: "NEEDS_CONSENT", needs_consent: true,
        will_read: ["他行帳戶餘額", "近 6 個月往來明細", "應收／應付帳款"], scope: ["balances", "transactions"],
        purpose: CHECKUP_PURPOSE, validity: `${CHECKUP_CONSENT_DAYS} 天，可隨時撤回`,
        message: "需負責人本人同意才能讀取他行資料（開放銀行 示範）。請先詢問；同意後以 consent_confirmed=true 再呼叫。" };
    }
    consent = grantConsent(ctx, cid, OTHER_BANK_A_SOURCE, ["balances", "transactions"], CHECKUP_PURPOSE, CHECKUP_CONSENT_DAYS);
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
  const { timeline: _t, ...brief } = ck;
  return { case_no: c.case_no, checkup: { ...brief, key_events: (ck.timeline as Row[]).slice(0, 8) },
    consent: consent ?? listActiveConsent(ctx, cid),
    next: "create_service_plan" };
}

function listActiveConsent(ctx: Ctx, cid: string | null): Row | null {
  const r = one(ctx, "SELECT * FROM consents WHERE customer_id=? AND source=? AND revoked IS NULL ORDER BY id DESC LIMIT 1", cid, OTHER_BANK_A_SOURCE);
  return r ? consentRow(ctx, r) : null;
}

function needCase(ctx: Ctx, s: Session): Row {
  const e = needCompany(ctx, s);
  if (e) return e;
  const c = latestCase(ctx, s.customer_id);
  if (!c || !c.checkup) return { error: "NO_CHECKUP", message: "Run start_business_checkup first (needs the owner's consent)." };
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

/** 外匯收支或交易申報書 fields, pre-filled from the supplier invoice and company data (示範). */
function fxForm(ctx: Ctx, p: Row, f: Row, rate: number | null): Row {
  return {
    form: "外匯收支或交易申報書（結購外匯專用）（示範）",
    申報日期: today(ctx), 申報義務人: p.company, 統一編號: p.tax_id, 負責人: p.representative,
    結購幣別: f.currency, 結購金額: f.amount, 等值新臺幣估算: rate === null ? null : Math.round(Number(f.amount) * rate),
    參考匯率: rate === null ? null : `${rate}（今日牌告即期賣出，示範）`,
    匯款性質: "進口貨款（貨品已進口，貨到後付款）", 性質別代碼: "190（示範，以中央銀行最新代碼表為準）",
    性質別依據: `供應商發票 ${String(f.invoice_no)}：${String(f.goods)}；付款條件 ${String(f.terms)}；裝船日 ${String(f.shipped)}`,
    受款人: f.supplier, 受款地區國別: f.country, 受款銀行: f.beneficiary_bank, SWIFT: f.swift,
    受款帳號: maskAcct(String(f.beneficiary_account)), 預定匯出日: f.due,
    備註: "公司、行號全年累積結購未達 5,000 萬美元者，免經中央銀行核准（示範，送出前由行員確認）",
  };
}

function prepareFxRemittance(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  const cid = s.customer_id;
  const id = a.invoice_id == null ? null : Number(a.invoice_id);
  const f = id === null
    ? one(ctx, "SELECT * FROM fx_invoices WHERE customer_id=? AND status='open' ORDER BY due LIMIT 1", cid)
    : one(ctx, "SELECT * FROM fx_invoices WHERE customer_id=? AND id=? AND status='open'", cid, id);
  if (!f) return { error: "NO_OPEN_FX_INVOICE", message: "找不到待付的外幣供應商發票。" };
  const p = profile(ctx, cid) as Row;
  const rate = jpySell(ctx, String(f.currency));
  const form = fxForm(ctx, p, f, rate);
  const twd = form.等值新臺幣估算 as number | null;
  if (c.fx_status !== "scheduled") touch(ctx, c.id, { fx: { invoice_id: f.id, form }, fx_status: "prepared" });
  else return { error: "ALREADY_SCHEDULED", message: "這筆外匯匯款已放行並預約匯出。" };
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
        `｜性質別 進口貨款 190（示範）｜預約匯出日 ${String(f.due)}`,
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
  const consent = consentValid(ctx, cid, OTHER_BANK_A_SOURCE, "transactions");
  const fx = one(ctx, "SELECT invoice_no, supplier FROM fx_invoices WHERE customer_id=? AND status='open' ORDER BY due LIMIT 1", cid);
  const d = (doc: string, status: "prefilled" | "from_other_bank" | "missing" | "pending", source: string) => ({ doc, status, source });
  return [
    d("公司登記資料（統編、設立日期、資本額、代表人）", "prefilled", `${String(p.registry)}：統編 ${String(p.tax_id)}、設立 ${String(p.founded)}、資本額 NT$${fmt0(Number(p.capital))}`),
    d("負責人身分證明", ACCT_READY.has(String(acct)) ? "prefilled" : "pending", "法人開戶時一併提供"),
    d("近 6 個月銀行往來明細", consent ? "from_other_bank" : "missing", consent ? "他行（開放銀行 示範，已授權）" : "需他行資料授權"),
    d("應收／應付帳款明細", consent ? "from_other_bank" : "missing", "健檢資料"),
    d("借款用途證明（供應商發票）", fx ? "prefilled" : "missing", fx ? `${String(fx.supplier)} ${String(fx.invoice_no)}` : "—"),
    d("最近一年 營利事業所得稅結算申報書", "missing", "請上傳"),
    d("最近 2 期 營業人銷售額與稅額申報書（401）", "missing", "請上傳"),
    d("最近年度財務報表", "missing", "請上傳"),
  ];
}

function precheckSmeLoan(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  const cid = s.customer_id;
  const p = profile(ctx, cid) as Row;
  const ck = parse(c.checkup) as Row;
  const gap = Number(ck.cash_gap ?? 0);
  const suggested = Math.max(100_000, Math.ceil((gap * 1.2) / 100_000) * 100_000);
  const asked = a.amount == null ? null : pyFloat(a.amount);
  if (asked !== null && !(asked > 0)) return { error: "BAD_ARGUMENTS", message: "amount must be a positive number" };
  const amount = asked ?? suggested;
  const years = daysBetween(String(p.founded), today(ctx)) / 365;
  const checks = [
    { item: "中小企業認定（資本額 ≤ NT$1 億 或 員工 < 200 人，示範）", pass: Number(p.capital) <= 100_000_000 || Number(p.employees) < 200,
      detail: `資本額 NT$${fmt0(Number(p.capital))}；員工 ${String(p.employees)} 人` },
    { item: "設立滿 1 年", pass: years >= 1, detail: `設立 ${String(p.founded)}` },
    { item: "他行往來無退票紀錄（示範）", pass: true, detail: "近 6 個月他行明細" },
    { item: "負責人與企業聯徵信用", pass: null, detail: "由授信專員查詢，AI 不查詢" },
  ];
  const program = amount <= INSTANT_GUARANTEE_CAP
    ? "信保「即時保」路徑（首次送保 NT$100 萬以內，可望當日核保；示範）"
    : "信保一般送保（示範）";
  const documents = loanDocs(ctx, cid, p, effective(ctx, c).acct);
  const loan = { product: "週轉金貸款（信保保證，示範）", amount, suggested_amount: suggested, basis: `現金缺口 NT$${fmt0(gap)} × 1.2，取整至 10 萬`,
    term: "1 年以內", program, eligibility: checks, documents, use_of_funds: "支付日本供應商進口貨款及營運週轉" };
  if (!["under_review", "approved"].includes(String(c.loan_status))) touch(ctx, c.id, { loan, loan_status: "prechecked" });
  return { ...loan, missing: documents.filter((x) => x.status === "missing").map((x) => x.doc), indicative: true, note: CREDIT_NOTE };
}

function applySmeLoan(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  if (c.loan_status === "under_review" || c.loan_status === "approved") return { error: "ALREADY_SUBMITTED", case: caseView(ctx, c) };
  if (c.loan_status !== "prechecked") return { error: "NO_PRECHECK", message: "Call precheck_sme_loan first." };
  const loan = parse(c.loan) as Row;
  const amount = a.amount == null ? Number(loan.amount) : pyFloat(a.amount);
  if (amount === null || !(amount > 0)) return { error: "BAD_ARGUMENTS", message: "amount must be a positive number" };
  const p = profile(ctx, s.customer_id) as Row;
  const missing = ((loan.documents as Row[]) ?? []).filter((x) => x.status === "missing").map((x) => String(x.doc));
  const params = { case_id: c.id, payee: "Formosa Demo Bank 授信審核", amount };
  return {
    needs: "gateway", action: "apply_sme_loan", params,
    card: {
      summary: `週轉金貸款申請（信保，示範）${String(p.company)} NT$${fmt0(amount)}｜案件 ${String(c.case_no)}｜本人電子簽署`,
      payee_type: null, status_zh: "待本人電子簽署",
      output: { amount, missing_documents: missing, note: CREDIT_NOTE },
      message: "貸款申請已預填，請負責人於 App 以交易確認碼完成電子簽署；簽署後送授信專員審核。AI 無法簽署，也不做授信決定。",
    },
  };
}

function executeLoanEsign(ctx: Ctx, ap: Row): Row {
  const p = (ap.params ?? {}) as Row;
  const c = one(ctx, "SELECT * FROM sme_cases WHERE id=? AND customer_id=?", Number(p.case_id), ap.customer_id as string);
  if (!c || c.loan_status !== "prechecked") return { error: "NO_PRECHECK" };
  const loan: Row = { ...(parse(c.loan) as Row), amount: Number(p.amount) };
  const missing = ((loan.documents as Row[]) ?? []).filter((x) => x.status === "missing").map((x) => String(x.doc));
  const ck = parse(c.checkup) as Row;
  const crId = createChangeRequest(ctx, {
    session: String(ap.session), customer_id: ap.customer_id as string, action: "sme_credit_review",
    params: { case_id: c.id, amount: Number(p.amount) },
    summary: `授信審核 · 專員｜${String(ck.company)} 週轉金（信保，示範）NT$${fmt0(Number(p.amount))}｜案件 ${String(c.case_no)}` +
      `｜現金缺口 NT$${fmt0(Number(ck.cash_gap))}（${String(ck.first_negative_date)} 轉負）｜缺件：${missing.join("、") || "無"}`,
    before: { status: "授信審核中" }, after: { status: "核准（由專員決定）" }, source: "staff_required",
  });
  touch(ctx, c.id, { loan, loan_status: "under_review", loan_cr: crId });
  return { status: "under_review", status_zh: "授信審核中", change_request_id: crId, queue: "授信審核 · 專員",
    message: "已完成本人電子簽署，送授信專員審核；結果會通知您。" };
}

/** Staff (授信專員) approved the credit request. The decision is theirs; this only records it. */
export function creditApprove(ctx: Ctx, params: Row, customerId: string | null): Row {
  const c = one(ctx, "SELECT * FROM sme_cases WHERE id=? AND customer_id=?", Number(params.case_id), customerId);
  if (!c || c.loan_status !== "under_review") return { error: "LOAN_NOT_UNDER_REVIEW" };
  touch(ctx, c.id, { loan_status: "approved" });
  return { status: "approved", status_zh: "授信專員已核准（示範）", case_no: c.case_no, amount: params.amount,
    note: "撥款前仍需補齊缺件並完成對保（示範）。" };
}

function ubos(p: Row): Row[] {
  return ((p.shareholders as Row[]) ?? []).filter((x) => Number(x.share) >= 0.25)
    .map((x) => ({ name: x.name, role: x.role, share: `${Math.round(Number(x.share) * 100)}%`, basis: "直接持股 ≥ 25%（示範）" }));
}

function startCorporateAccountOpening(ctx: Ctx, s: Session, a: A): Row {
  const c = needCase(ctx, s);
  if ("error" in c) return c;
  if (ACCT_READY.has(String(c.acct_status))) return { error: "ALREADY_SUBMITTED", case: caseView(ctx, c) };
  const p = profile(ctx, s.customer_id) as Row;
  const form = {
    form: "法人線上開戶申請（示範）", 公司名稱: p.company, 統一編號: p.tax_id, 組織類型: p.org_type, 設立日期: p.founded,
    資本額: p.capital, 登記地址: p.address, 營業項目: p.business_items, 資料來源: p.registry,
    負責人: { name: p.representative, verified: "簡訊 OTP（示範；正式流程另以自然人憑證或他行帳戶驗證）" },
    實質受益人: ubos(p), 帳戶: "新臺幣活期存款（營運帳戶）＋外匯存款", 用途: "營運收付、進口貨款匯出",
  };
  if (a.owner_confirmed !== true) {
    if (!c.acct_status) touch(ctx, c.id, { acct: form, acct_status: "draft" });
    return { status: "NEEDS_OWNER_CONFIRMATION", form,
      message: "開戶資料已由商工登記與他行資料預填。請負責人確認「負責人」與「實質受益人」正確，確認後以 owner_confirmed=true 再呼叫。" };
  }
  touch(ctx, c.id, { acct: form, acct_status: "draft" });
  const params = { case_id: c.id, payee: "Formosa Demo Bank 法人開戶", tax_id: p.tax_id };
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
    params: { case_id: c.id }, summary: `法人開戶 KYC 覆核 · 專員｜${String(form.公司名稱)}（統編 ${String(form.統一編號)}）｜案件 ${String(c.case_no)}`,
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
  create_service_plan: { fn: createServicePlan, required: [], optional: ["goal"] },
  get_service_plan: { fn: (ctx, s) => getServicePlan(ctx, s), required: [], optional: [] },
  prepare_fx_remittance: { fn: prepareFxRemittance, required: [], optional: ["invoice_id"] },
  precheck_sme_loan: { fn: precheckSmeLoan, required: [], optional: ["amount"] },
  apply_sme_loan: { fn: applySmeLoan, required: [], optional: ["amount"] },
  start_corporate_account_opening: { fn: startCorporateAccountOpening, required: [], optional: ["owner_confirmed"] },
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
