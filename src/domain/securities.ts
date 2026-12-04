// 證券開戶 at the 金控's sister securities firm 「Formosa Demo 證券（示範）」. Fictional; uncertain details marked 示範.
// The bank only collects the application; the assistant never recommends stocks or products.
import type { Ctx, Row } from "./util.ts";
import { addDays, all, digits, nowIso, one, pyDumps, run, sixDigits, text, today } from "./util.ts";
import type { Session, Tool } from "./bank.ts";
import { isExternal, maskAcct, needVerified } from "./bank.ts";
import { registerExecutor } from "./gateway.ts";
import { createChangeRequest } from "./review.ts";

type A = Record<string, unknown>;

export const FIRM = "Formosa Demo 證券（示範）";
export const NO_ADVICE = "本助理不提供任何投資建議，不推薦個股或金融商品。The assistant gives no investment advice and recommends no stocks or products.";
export const CONSENT_REASON = "共享姓名、地址以外資料需本人同意（共同行銷管理辦法§11）";
export const TRADING_LIMIT = "第一類：每日買賣額度 NT$4,990,000（依臺灣證券交易所 網路開戶 作業標準，示範）";
export const IDENTITY_METHODS = ["交割銀行確認", "自然人憑證", "他行帳戶", "晶片金融卡", "金融Fast-ID"];

export const STATUS_ZH: Record<string, string> = {
  draft: "申請中", pending_esign: "待本人電子簽署", under_review: "審核中", opened: "開戶完成", rejected: "未核准",
};

export const SCHEMA: string[] = [
  "DROP TABLE IF EXISTS securities_applications",
  `CREATE TABLE securities_applications (id INTEGER PRIMARY KEY, customer_id TEXT, session TEXT, firm TEXT, purpose TEXT,
    status TEXT, risk_answers TEXT, risk_score INTEGER, risk_profile TEXT, risk_rr TEXT, risk_valid_until TEXT,
    settlement_account TEXT, identity_method TEXT, trading_limit TEXT, securities_account TEXT, created TEXT, updated TEXT)`,
];

/** 投資屬性問卷 (KYC, 金融消費者保護法§9 適合度): 5 questions, answers a/b/c scored 1/2/3. */
export const QUESTIONNAIRE = [
  { id: 1, topic: "投資經驗", q: "您的投資經驗？", options: { a: "無或未滿 1 年", b: "1–5 年", c: "5 年以上" } },
  { id: 2, topic: "投資期間", q: "預計的投資期間？", options: { a: "1 年以內", b: "1–3 年", c: "3 年以上" } },
  { id: 3, topic: "損失承受度", q: "可承受的最大損失？", options: { a: "不能接受損失", b: "10% 以內", c: "超過 10%" } },
  { id: 4, topic: "收入來源", q: "主要收入來源？", options: { a: "退休金或無固定收入", b: "薪資", c: "薪資及投資或事業收入" } },
  { id: 5, topic: "投資目的", q: "投資目的？", options: { a: "保本", b: "穩定收益", c: "追求資本成長" } },
];

/** Score → the firm's own labels (示範), mapped to product risk levels RR1–RR5. */
export function riskProfile(score: number): { profile: string; rr: string } {
  if (score <= 8) return { profile: "保守型", rr: "RR1–RR2" };
  if (score <= 12) return { profile: "穩健型", rr: "RR1–RR3" };
  return { profile: "積極型", rr: "RR1–RR5" };
}

function crossSellBlocked(ctx: Ctx, cid: string | null): boolean {
  const r = one(ctx, "SELECT block_cross_sell FROM prefs WHERE customer_id=?", cid);
  return Boolean(r && Number(r.block_cross_sell) === 1);
}
const NEEDS_CONSENT = (): Row => ({
  status: "NEEDS_CONSENT", needs_consent: true, reason: CONSENT_REASON,
  message: `在 ${FIRM} 開戶需將姓名、地址以外之開戶資料提供予金控子公司，須客戶本人同意；客戶可隨時退出。` +
    "請先詢問客戶；同意後以 update_contact_preferences 設定 block_cross_sell=false。",
});

function openApp(ctx: Ctx, cid: string | null): Row | null {
  return one(ctx, "SELECT * FROM securities_applications WHERE customer_id=? AND status IN ('draft','pending_esign','under_review') ORDER BY id DESC LIMIT 1", cid);
}
function latestApp(ctx: Ctx, cid: string | null): Row | null {
  return one(ctx, "SELECT * FROM securities_applications WHERE customer_id=? ORDER BY id DESC LIMIT 1", cid);
}
export function appView(r: Row): Row {
  let answers: unknown = null;
  try {
    answers = r.risk_answers ? JSON.parse(String(r.risk_answers)) : null;
  } catch {
    answers = r.risk_answers;
  }
  return {
    application_id: r.id, firm: r.firm, status: r.status, status_zh: STATUS_ZH[String(r.status)] ?? r.status, purpose: r.purpose,
    risk_profile: r.risk_profile, risk_rr: r.risk_rr, risk_score: r.risk_score, risk_answers: answers, risk_valid_until: r.risk_valid_until,
    settlement_account: r.settlement_account ? maskAcct(String(r.settlement_account)) : null, identity_method: r.identity_method,
    trading_limit: r.trading_limit, securities_account: r.securities_account ? maskAcct(String(r.securities_account)) : null,
    customer_id: r.customer_id, created: r.created, updated: r.updated,
  };
}

function start(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  if (crossSellBlocked(ctx, s.customer_id)) return NEEDS_CONSENT();
  const opened = one(ctx, "SELECT * FROM securities_applications WHERE customer_id=? AND status='opened' LIMIT 1", s.customer_id);
  if (opened) return { error: "ALREADY_OPENED", application: appView(opened), message: "客戶已於本證券商開戶完成，無需重複申請。" };
  let app = openApp(ctx, s.customer_id);
  if (!app) {
    const purpose = text(a.purpose) || null;
    const { lastId } = run(ctx,
      "INSERT INTO securities_applications (customer_id, session, firm, purpose, status, identity_method, trading_limit, created, updated) VALUES (?,?,?,?,?,?,?,?,?)",
      s.customer_id, s.sid, FIRM, purpose, "draft", "交割銀行確認", TRADING_LIMIT, nowIso(ctx), nowIso(ctx));
    app = one(ctx, "SELECT * FROM securities_applications WHERE id=?", lastId) as Row;
  }
  return {
    application: appView(app),
    questionnaire: QUESTIONNAIRE,
    next_steps: ["submit_risk_profile：投資屬性問卷（5 題，依金融消費者保護法§9 適合度原則必填，結果有效 1 年）",
      "choose_settlement_account：交割帳戶須為本人（實名）帳戶；本流程使用本行帳戶",
      "confirm_securities_application：本人電子簽署確認（交易確認碼）"],
    identity_note: "身分確認方式：交割銀行確認（既有客戶經簡訊 OTP 驗證並以本行帳戶為交割帳戶）。其他方式：自然人憑證、他行帳戶、晶片金融卡、金融Fast-ID。",
    no_advice: NO_ADVICE,
  };
}

function submitRiskProfile(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  const app = openApp(ctx, s.customer_id);
  if (!app || app.status !== "draft") return { error: "NO_DRAFT_APPLICATION", message: "Call start_securities_account_opening first." };
  const raw = Array.isArray(a.answers) ? a.answers : [];
  const score: number[] = raw.map((x): number => {
    const v = String(x).trim().toLowerCase();
    return v === "a" || v === "1" ? 1 : v === "b" || v === "2" ? 2 : v === "c" || v === "3" ? 3 : 0;
  });
  if (score.length !== QUESTIONNAIRE.length || score.includes(0)) {
    return { error: "BAD_ANSWERS", message: "Give 5 answers, each a, b or c.", questionnaire: QUESTIONNAIRE };
  }
  const total = score.reduce((t, x) => t + x, 0);
  const { profile, rr } = riskProfile(total);
  const validUntil = addDays(today(ctx), 365);
  run(ctx, "UPDATE securities_applications SET risk_answers=?, risk_score=?, risk_profile=?, risk_rr=?, risk_valid_until=?, updated=? WHERE id=?",
    pyDumps(raw.map((x) => String(x).trim().toLowerCase())), total, profile, rr, validUntil, nowIso(ctx), app.id);
  return { risk_score: total, risk_profile: profile, suitable_risk_levels: rr, valid_until: validUntil,
    note: "投資屬性分類為本證券商自訂（示範），對應商品風險等級 RR1–RR5；結果有效 1 年，到期需重新評估。", no_advice: NO_ADVICE };
}

function chooseSettlementAccount(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  const app = openApp(ctx, s.customer_id);
  if (!app || app.status !== "draft") return { error: "NO_DRAFT_APPLICATION" };
  const want = digits(a.account_id);
  if (want.length < 4) return { error: "BAD_ACCOUNT_ID" };
  const acct = all(ctx, "SELECT * FROM accounts WHERE customer_id=? AND currency='TWD' ORDER BY no", s.customer_id)
    .filter((r) => !isExternal(r))
    .find((r) => digits(r.no) === want || (want.length === 4 && digits(r.no).endsWith(want)));
  if (!acct) {
    return { error: "NOT_OWN_TWD_ACCOUNT", message: "交割帳戶須為客戶本人（實名）之新臺幣帳戶；本流程使用本行帳戶。" };
  }
  run(ctx, "UPDATE securities_applications SET settlement_account=?, identity_method=?, updated=? WHERE id=?",
    acct.no, "交割銀行確認", nowIso(ctx), app.id);
  return { settlement_account: maskAcct(String(acct.no)), holder: "本人（實名）", bank: "Formosa Demo Bank（代碼 999）",
    identity_method: "交割銀行確認", note: "交割帳戶須為本人（實名）帳戶，不限特定銀行；本流程使用本行帳戶。" };
}

function confirmApplication(ctx: Ctx, s: Session): Row {
  const e = needVerified(s);
  if (e) return e;
  if (crossSellBlocked(ctx, s.customer_id)) return NEEDS_CONSENT();
  const app = openApp(ctx, s.customer_id);
  if (!app || app.status !== "draft") return { error: "NO_DRAFT_APPLICATION" };
  const missing: string[] = [];
  if (!app.risk_profile || String(app.risk_valid_until) < today(ctx)) missing.push("submit_risk_profile");
  if (!app.settlement_account) missing.push("choose_settlement_account");
  if (missing.length) return { error: "MISSING_STEPS", missing };
  const params = { application_id: app.id, payee: FIRM, payee_account: String(app.settlement_account) };
  return {
    needs: "gateway", action: "confirm_securities_application", params,
    card: {
      summary: `證券開戶申請 ${FIRM}｜投資屬性 ${String(app.risk_profile)}｜交割帳戶 ${maskAcct(String(app.settlement_account))}｜身分確認 交割銀行確認`,
      payee_type: null, status_zh: "待本人電子簽署",
      output: { application_id: app.id, risk_profile: app.risk_profile, settlement_account: maskAcct(String(app.settlement_account)), no_advice: NO_ADVICE },
      message: "開戶申請已建立，請客戶本人於 App 以交易確認碼完成電子簽署；簽署後送證券商審核。AI 經辦無法代為簽署。",
    },
  };
}

function getApplication(ctx: Ctx, s: Session): Row {
  const e = needVerified(s);
  if (e) return e;
  const app = latestApp(ctx, s.customer_id);
  if (!app) return { status: "NONE", message: "尚無證券開戶申請。", no_advice: NO_ADVICE };
  return { application: appView(app), no_advice: NO_ADVICE };
}

/** Customer e-signed: the application goes to 審核中 and a staff change request asks for final approval. */
function executeEsign(ctx: Ctx, a: Row): Row {
  const p = (a.params ?? {}) as Row;
  const app = one(ctx, "SELECT * FROM securities_applications WHERE id=? AND customer_id=?", Number(p.application_id), a.customer_id as string);
  if (!app || app.status !== "draft") return { error: "NO_DRAFT_APPLICATION" };
  run(ctx, "UPDATE securities_applications SET status='under_review', updated=? WHERE id=?", nowIso(ctx), app.id);
  const crId = createChangeRequest(ctx, {
    session: String(a.session), customer_id: a.customer_id as string, action: "securities_final_approval",
    params: { application_id: app.id }, summary: `證券開戶最終核准：${FIRM}，申請 #${String(app.id)}（${String(app.risk_profile)}）`,
    before: { status: "審核中" }, after: { status: "開戶完成" }, source: "staff_required",
  });
  return { status: "under_review", status_zh: "審核中", application_id: app.id, change_request_id: crId,
    message: "已完成本人電子簽署，送證券商審核中；審核完成後通知客戶。" };
}

/** Staff final approval: 開戶完成, with a (masked) demo securities account number. */
export function finalApprove(ctx: Ctx, params: Row, customerId: string | null): Row {
  const app = one(ctx, "SELECT * FROM securities_applications WHERE id=? AND customer_id=?", Number(params.application_id), customerId);
  if (!app || app.status !== "under_review") return { error: "APPLICATION_NOT_UNDER_REVIEW" };
  const acct = `9800-${sixDigits()}${String(Number(app.id) % 10)}`;
  run(ctx, "UPDATE securities_applications SET status='opened', securities_account=?, updated=? WHERE id=?", acct, nowIso(ctx), app.id);
  return { status: "opened", status_zh: "開戶完成", application_id: app.id, firm: FIRM, securities_account: maskAcct(acct),
    trading_limit: TRADING_LIMIT,
    notes: ["集保e手掌握（TDCC）可查詢持股，僅供查詢；下單須透過證券商。", `交易請使用 ${FIRM} 之 App 下單。`, NO_ADVICE] };
}

export const TOOLS: Record<string, Tool> = {
  start_securities_account_opening: { fn: start, required: [], optional: ["purpose"] },
  submit_risk_profile: { fn: submitRiskProfile, required: ["answers"], optional: [] },
  choose_settlement_account: { fn: chooseSettlementAccount, required: ["account_id"], optional: [] },
  confirm_securities_application: { fn: (ctx, s) => confirmApplication(ctx, s), required: [], optional: [] },
  get_securities_application: { fn: (ctx, s) => getApplication(ctx, s), required: [], optional: [] },
};

registerExecutor("confirm_securities_application", executeEsign);

export function snapshot(ctx: Ctx): Row[] {
  return all(ctx, "SELECT * FROM securities_applications ORDER BY id DESC").map(appView);
}
