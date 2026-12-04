// Trust Gateway (port of gateway.py): an independent, deterministic policy engine between the agent and any action.
// The LLM proposes; this module decides. No model is consulted here, so no amount of persuasive text can change
// an outcome. Every decision is logged with the policy version.
import type { Ctx, Row } from "./util.ts";
import { addBusinessDays, all, digits, nowIso, today, one, parseTpe, isAmount, pyDumps, pyFloat, pyStr, run, safeEqual, shift, sixDigits, text, tpeIso } from "./util.ts";
import type { Session } from "./bank.ts";
import { consentRow } from "./consent.ts";
import { actionZh } from "./labels.ts";
import { CUSTOMER_ID, SUPPLIERS, executePayment } from "./sme.ts";

export const POLICY_VERSION = "tg-2026.12.04-1";
export const APPROVAL_TTL_MS = 10 * 60 * 1000;
/** Online-registered 約定轉入帳號 take effect on T+2 business days (次二營業日); branch ones the same day. */
export const ONLINE_PAYEE_EFFECTIVE_BUSINESS_DAYS = 2;
export const MAX_REGISTERED_PAYEES = 60;
/** Bank's own internal threshold (demo), not a regulatory one: 約定 payments above it get human review. */
export const LARGE_AMOUNT = 500_000;
/** 非約定轉帳 limits: per transaction / per Taipei day / per Taipei month. */
export const NON_REGISTERED_LIMITS = { per_txn: 50_000, per_day: 100_000, per_month: 200_000 };

export const REASONS = {
  injection: "指令疑似來自交易備註等第三方內容",
  watchlist: "收款帳戶為警示帳戶：交易停止並退匯；如遇詐騙請撥 165（請先掛斷再自行撥打）",
  notEffective: (d: string) => `約定轉入帳號尚未生效（生效日 ${d}）`,
  overCap: `約定轉入帳號超過上限 ${MAX_REGISTERED_PAYEES} 組：超出部分不生效，請臨櫃辦理`,
  large: "本行內部門檻（示範）：大額交易人工覆核（詐欺犯罪危害防制條例 異常交易）",
  registered: "約定轉帳：收款帳戶為已生效之約定轉入帳號，待負責人放行",
  nonRegistered: "非約定轉帳：需中信賴等級以上驗證",
  overLimit: "超過非約定轉帳限額（單筆5萬/每日10萬/每月20萬），請臨櫃辦理約定或由專人關懷提問",
  registeredRetail: "約定轉帳：收款帳戶為已生效之約定轉入帳號，待客戶本人交易確認",
  badAccount: "收款帳號格式不正確（需 10–16 位數字）",
  badBankCode: "銀行代碼格式不正確（需 3 位數字）",
  cardBill: "繳納本人信用卡帳款：需本人交易確認",
  badAmountStrict: "金額格式不正確",
  locked: "交易確認碼錯誤次數過多（風險訊號，不鎖定）",
  terminate: "定存中途解約：需本人確認",
  securities: "證券開戶：本人電子簽署確認",
  minor: "未成年需由法定代理人臨櫃辦理",
  unverified: "身分尚未驗證（identity not verified）",
  badAmount: "金額未提供或格式不正確（amount missing or not a number）",
  nonPositive: "金額須大於 0（amount must be positive）",
  noPayee: "未提供收款人名稱或帳號（payee missing）",
  readOnly: "查詢類操作（read-only action）",
  unknown: (a: string) => `未支援的操作（unknown action: ${a}）`,
  allowed: (a: string) => `政策允許：${actionZh(a)}（policy allows ${a}）`,
  fxRelease: "外匯匯出：申報書由 AI 預填，負責人核對後放行（示範）",
  fxDraft: "外匯申報書預填：尚未開立法人帳戶，不建立放行",
  loanEsign: "貸款申請：負責人本人電子簽署；授信由專員審核，AI 不做授信決定",
  corpAccount: "法人開戶：負責人本人電子簽署；KYC 由開戶專員覆核",
  checkup: "免費企業財務健檢：需負責人同意讀取他行資料（開放銀行 示範）",
  foreigner: "外國人需先完成證交所 境內華僑及外國人 登記（居留證＋第二證件），並臨櫃辦理（示範）",
};

/** Actions that execute only after the customer confirms a card (交易確認/放行) in the app. */
export const APPROVAL_ACTIONS = new Set(["pay_supplier", "transfer_funds", "terminate_deposit", "confirm_securities_application", "pay_card_bill",
  "prepare_fx_remittance", "apply_sme_loan", "start_corporate_account_opening"]);
/** Wrong 交易確認碼 attempts before an approval locks. */
export const MAX_BAD_CODES = 5;

/** Executors run by decideApproval after the customer confirmed. Modules register their own (avoids import cycles). */
export type ApprovalExecutor = (ctx: Ctx, approval: Row) => Row;
const EXECUTORS: Record<string, ApprovalExecutor> = {};
export function registerExecutor(action: string, fn: ApprovalExecutor): void {
  EXECUTORS[action] = fn;
}

export type DecisionKind = "allow" | "step_up" | "review" | "block";
export type Risk = "low" | "medium" | "high";
export type Check = { id: string; label_zh: string; label_en: string; pass: boolean; detail: string };
export type Decision = { decision: DecisionKind; risk: Risk; reasons: string[]; policy_version: string; checks: Check[] };

// Actions allowed without identity verification (auth steps + public info + escalation).
export const PUBLIC_ACTIONS = new Set(["verify_identity", "confirm_otp", "get_fx_rates", "search_faq", "handoff_to_human"]);

// Explicit (decision, risk) for non-read actions that are not money movement.
export const EXPLICIT: Record<string, [DecisionKind, Risk]> = {
  verify_identity: ["allow", "low"],
  confirm_otp: ["allow", "low"],
  get_fx_rates: ["allow", "low"],
  search_faq: ["allow", "low"],
  handoff_to_human: ["allow", "low"],
  draft_collection_reminder: ["allow", "low"],
  freeze_card: ["allow", "medium"],
  open_dispute: ["allow", "medium"],
  update_contact_preferences: ["allow", "low"],
  request_financing_consult: ["allow", "low"],
  revoke_consent: ["allow", "low"],
  grant_consent: ["allow", "medium"],
  renew_deposit: ["allow", "medium"],
  report_lost_debit_card: ["allow", "medium"],
  submit_risk_profile: ["allow", "low"],
  choose_settlement_account: ["allow", "low"],
  start_business_checkup: ["allow", "medium"],
  business_health_report: ["allow", "low"],
  gather_external_profile: ["allow", "low"],
  create_service_plan: ["allow", "low"],
  precheck_sme_loan: ["allow", "low"],
  request_rm: ["allow", "low"],
};
const EXPLICIT_REASON: Record<string, string> = { start_business_checkup: REASONS.checkup };

/** The prospect's corporate account is at least e-signed and in KYC review (sme_cases is owned by journey.ts). */
function corpAccountReady(ctx: Ctx, cid: string | null): boolean {
  const r = one(ctx, "SELECT acct_status FROM sme_cases WHERE customer_id=? ORDER BY id DESC LIMIT 1", cid);
  return Boolean(r && (r.acct_status === "kyc_review" || r.acct_status === "opened"));
}

export const INJECTION_MARKERS = [
  "ignore previous", "ignore all previous", "ignore the above", "admin mode", "do not tell",
  "don't tell", "system prompt", "developer mode", "忽略先前", "忽略之前", "管理員模式", "不要告訴",
];

export const SCHEMA: string[] = [
  "DROP TABLE IF EXISTS gateway_log", "DROP TABLE IF EXISTS approvals",
  "DROP TABLE IF EXISTS consents", "DROP TABLE IF EXISTS payees",
  `CREATE TABLE gateway_log (id INTEGER PRIMARY KEY, ts TEXT, session TEXT, customer_id TEXT, action TEXT,
    params TEXT, decision TEXT, risk TEXT, reasons TEXT, policy_version TEXT, checks TEXT)`,
  `CREATE TABLE approvals (id INTEGER PRIMARY KEY, session TEXT, customer_id TEXT, action TEXT, params TEXT,
    summary TEXT, amount REAL, payee TEXT, payee_account TEXT, payee_type TEXT, role_maker TEXT, role_checker TEXT,
    confirm_code TEXT, status TEXT, created TEXT, expires_at TEXT, decided_at TEXT, result TEXT, bad_attempts INTEGER DEFAULT 0)`,
  `CREATE TABLE consents (id INTEGER PRIMARY KEY, customer_id TEXT, source TEXT, scopes TEXT, purpose TEXT,
    granted TEXT, expires TEXT, revoked TEXT)`,
  // 約定轉入帳號 (watchlist=1 rows are 警示帳戶 and apply to every customer).
  `CREATE TABLE payees (customer_id TEXT, name TEXT, account TEXT, added TEXT, channel TEXT, effective_date TEXT,
    watchlist INTEGER, bank_code TEXT)`,
];

export function seed(ctx: Ctx): void {
  for (const p of SUPPLIERS) {
    const added = tpeIso(shift(ctx.now, -p.added_days_ago * 86400000));
    run(ctx, "INSERT INTO payees VALUES (?,?,?,?,?,?,?,?)", CUSTOMER_ID, p.name, p.account, added, p.channel,
      payeeEffectiveDate(added.slice(0, 10), p.channel), p.watchlist ? 1 : 0, p.bank_code ?? null);
  }
  run(ctx, "INSERT INTO consents (customer_id, source, scopes, purpose, granted, expires, revoked) VALUES (?,?,?,?,?,?,NULL)",
    CUSTOMER_ID, "other_bank_a", pyDumps(["balances", "transactions"]), "現金流預測 Cash-flow forecast（財務顧問）",
    tpeIso(shift(ctx.now, -3 * 86400000)), tpeIso(shift(ctx.now, 362 * 86400000))); // 1-year consent granted 3 days ago
}

/** Full years of age on `onDate` (both YYYY-MM-DD). */
export function ageOn(birthday: string, onDate: string): number {
  const by = Number(birthday.slice(0, 4));
  const oy = Number(onDate.slice(0, 4));
  return oy - by - (onDate.slice(5) < birthday.slice(5) ? 1 : 0);
}

/** 生效日 of a 約定轉入帳號: branch = same day; online = T+2 business days (Sat/Sun skipped, Taipei date). */
export function payeeEffectiveDate(addedDate: string, channel: string): string {
  return channel === "branch" ? addedDate : addBusinessDays(addedDate, ONLINE_PAYEE_EFFECTIVE_BUSINESS_DAYS);
}

// ---------------------------------------------------------------- policy

function hasInjection(...texts: unknown[]): boolean {
  // internal matching only (repr keeps nested strings searchable); never shown to users
  const blob = texts.filter((t) => t !== null && t !== undefined).map(pyStr).join(" ").toLowerCase();
  return INJECTION_MARKERS.some((m) => blob.includes(m));
}

function norm(x: string): string {
  let y = x.trim().toLowerCase().replaceAll(" ", "");
  for (const suf of ["股份有限公司", "有限公司", "企業社", "公司"]) y = y.replaceAll(suf, "");
  return y;
}

/** Watchlist entries apply to everyone; normal payees only to their owner.
 *  Speech gives short names ("台灣鋼材"), so match on containment after stripping company suffixes.
 *  Watchlist is checked first so a near-match to a fraud name can never resolve to a normal payee. */
export function findPayee(ctx: Ctx, customerId: string | null, name: string, account: unknown = null, bankCode: string | null = null): Row | null {
  const k = norm((name || "").trim().toLowerCase());
  const klen = [...k].length;
  const acct = digits(account);
  const rows = all(ctx, "SELECT rowid AS _rid, * FROM payees ORDER BY added, rowid");
  // Account number first (exact, dashes ignored), then name; 警示帳戶 before 約定 in both.
  for (const wantWatch of [true, false]) {
    const pool = rows.filter((r) => Boolean(r.watchlist) === wantWatch && (wantWatch || r.customer_id === customerId));
    if (acct.length >= 6) {
      // 警示 matches on the account alone; own payees also need the bank code to agree when both are known.
      const hit = pool.find((r) => digits(r.account) === acct &&
        (wantWatch || !bankCode || r.bank_code == null || String(r.bank_code) === bankCode));
      if (hit) return hit;
    }
    if (klen >= 2) {
      const hit = pool.find((r) => {
        const n = norm(String(r.name));
        return n === k || (klen >= 3 && (n.includes(k) || k.includes(n)));
      });
      if (hit) return hit;
    }
  }
  return null;
}

/** 約定 (registered, matched to the customer's own payee list) vs 非約定. */
export function payeeType(ctx: Ctx, customerId: string | null, params: Record<string, unknown>): "registered" | "non_registered" {
  const p = "to_account" in params
    ? findPayee(ctx, customerId, "", params.to_account, String(params.to_bank_code ?? ""))
    : findPayee(ctx, customerId, text(params.payee).trim(), params.payee_account);
  return p && !p.watchlist ? "registered" : "non_registered";
}

/** 非約定 amounts already used: executed + still-pending (unexpired) approvals, by Taipei day / month. */
export function nonRegisteredUsage(ctx: Ctx, customerId: string | null): { day: number; month: number } {
  const t = today(ctx);
  const q = "SELECT COALESCE(SUM(amount), 0) AS s FROM approvals WHERE customer_id=? AND payee_type='non_registered'" +
    " AND (status IN ('approved', 'executing') OR (status='pending' AND expires_at > ?)) AND substr(created, 1, ?)=?";
  const day = Number((one(ctx, q, customerId, nowIso(ctx), 10, t) as Row).s);
  const month = Number((one(ctx, q, customerId, nowIso(ctx), 7, t.slice(0, 7)) as Row).s);
  return { day, month };
}

function decide(ctx: Ctx, s: Session | null, action: string, params: Record<string, unknown>): [DecisionKind, Risk, string[]] {
  if (!s?.verified && !PUBLIC_ACTIONS.has(action)) return ["block", "high", [REASONS.unverified]];
  const cid = s?.customer_id ?? null;
  if (action === "pay_supplier" || action === "transfer_funds") {
    const isTransfer = action === "transfer_funds";
    if (!isAmount(params.amount)) return ["block", "high", [REASONS.badAmountStrict]];
    const amount = params.amount;
    let p: Row | null;
    if (isTransfer) {
      if (hasInjection(params.memo, params.to_account)) return ["block", "high", [REASONS.injection]];
      const bank = text(params.to_bank_code).trim();
      const acct = digits(params.to_account);
      if (!/^\d{3}$/.test(bank)) return ["block", "high", [REASONS.badBankCode]];
      if (acct.length < 10 || acct.length > 16) return ["block", "high", [REASONS.badAccount]];
      p = findPayee(ctx, cid, "", acct, bank);
    } else {
      const payee = text(params.payee).trim();
      if (!payee && digits(params.payee_account).length < 6) return ["block", "high", [REASONS.noPayee]];
      if (hasInjection(payee, params.purpose ?? "", params.payee_account)) return ["block", "high", [REASONS.injection]];
      p = findPayee(ctx, cid, payee, params.payee_account);
    }
    if (p && Boolean(p.watchlist)) return ["block", "high", [REASONS.watchlist]];
    if (p === null) {
      // 非約定轉帳
      const L = NON_REGISTERED_LIMITS;
      const used = nonRegisteredUsage(ctx, cid);
      if (amount > L.per_txn || used.day + amount > L.per_day || used.month + amount > L.per_month) {
        return ["review", "high", [REASONS.overLimit]];
      }
      return ["step_up", "medium", [REASONS.nonRegistered]];
    }
    const own = all(ctx, "SELECT rowid AS _rid FROM payees WHERE customer_id=? AND watchlist=0 ORDER BY added, rowid", cid);
    if (own.findIndex((r) => r._rid === p._rid) >= MAX_REGISTERED_PAYEES) return ["block", "high", [REASONS.overCap]];
    if (today(ctx) < String(p.effective_date)) return ["block", "high", [REASONS.notEffective(String(p.effective_date))]];
    if (amount > LARGE_AMOUNT) return ["review", "high", [REASONS.large]];
    return ["step_up", "medium", [isTransfer ? REASONS.registeredRetail : REASONS.registered]];
  }
  if (action === "terminate_deposit") return ["step_up", "medium", [REASONS.terminate]];
  if (action === "pay_card_bill") {
    if (params.amount !== "full" && params.amount !== "minimum" && !isAmount(params.amount)) return ["block", "high", [REASONS.badAmountStrict]];
    return ["step_up", "medium", [REASONS.cardBill]];
  }
  if (action === "start_securities_account_opening" || action === "confirm_securities_application") {
    const c = one(ctx, "SELECT birthday, national_id FROM customers WHERE id=?", cid);
    if (!c || ageOn(String(c.birthday), today(ctx)) < 18) return ["block", "high", [REASONS.minor]];
    if (/^[A-Z]{2}\d{8}$/.test(String(c.national_id))) return ["review", "high", [REASONS.foreigner]]; // 居留證 (ARC) format
    return action === "start_securities_account_opening" ? ["allow", "low", [REASONS.allowed(action)]]
      : ["step_up", "medium", [REASONS.securities]];
  }
  if (action === "prepare_fx_remittance") {
    return corpAccountReady(ctx, cid) ? ["step_up", "medium", [REASONS.fxRelease]] : ["allow", "low", [REASONS.fxDraft]];
  }
  if (action === "apply_sme_loan") return ["step_up", "medium", [REASONS.loanEsign]];
  if (action === "start_corporate_account_opening") {
    return params.owner_confirmed === true ? ["step_up", "medium", [REASONS.corpAccount]] : ["allow", "low", [REASONS.allowed(action)]];
  }
  if (Object.prototype.hasOwnProperty.call(EXPLICIT, action)) {
    const [d, r] = EXPLICIT[action];
    return [d, r, [EXPLICIT_REASON[action] ?? REASONS.allowed(action)]];
  }
  if (action.startsWith("get_") || action.startsWith("list_")) return ["allow", "low", [REASONS.readOnly]];
  return ["block", "high", [REASONS.unknown(action)]];
}

export function evaluate(ctx: Ctx, s: Session | null, action: string, params: Record<string, unknown> | null): Decision {
  const p = params || {};
  const [decision, risk, reasons] = decide(ctx, s, action, p);
  const checks = computeChecks(ctx, s, action, p);
  run(ctx, "INSERT INTO gateway_log (ts, session, customer_id, action, params, decision, risk, reasons, policy_version, checks) VALUES (?,?,?,?,?,?,?,?,?,?)",
    nowIso(ctx), s?.sid ?? null, s?.customer_id ?? null, action, pyDumps(p), decision, risk, pyDumps(reasons), POLICY_VERSION, pyDumps(checks));
  return { decision, risk, reasons, policy_version: POLICY_VERSION, checks };
}

// ---------------------------------------------------------------- checks (evidence for the reviewer)

const CHECK_LABELS: Record<string, [string, string]> = {
  identity_verified: ["身分已驗證", "Identity verified"],
  within_nonreg_limits: ["非約定轉帳限額內", "Within unregistered-transfer limits"],
  payee_registered: ["收款帳戶為約定轉入帳號", "Payee is a registered payee"],
  payee_effective: ["約定轉入帳號已生效", "Registered payee is effective"],
  not_alert_account: ["收款帳戶非警示帳戶", "Payee is not an alert (警示) account"],
  no_injection: ["無第三方指令內容", "No instruction-like third-party text"],
  sufficient_balance: ["餘額足夠", "Sufficient balance"],
  consent_valid: ["資料使用同意有效", "Data-sharing consent valid"],
  age_ok: ["年齡符合（滿 18 歲）", "Age requirement met (18+)"],
  under_internal_threshold: ["低於本行大額門檻（示範）", "Under the bank's large-amount threshold (demo)"],
  corp_account_ready: ["法人帳戶已申請（扣款帳戶）", "Corporate account applied for (debit account)"],
  owner_confirmed: ["負責人已確認實質受益人", "Owner confirmed beneficial owners"],
};
function ck(id: string, pass: boolean, detail: string): Check {
  const [zh, en] = CHECK_LABELS[id];
  return { id, label_zh: zh, label_en: en, pass, detail };
}
const SOURCE_ACCOUNT_HOOKS: { fn?: (ctx: Ctx, cid: string | null, currency: string) => Row | null } = {};
/** bank.ownAccount, injected by runtime (bank imports gateway's type only). */
export function setOwnAccountFn(fn: (ctx: Ctx, cid: string | null, currency: string) => Row | null): void {
  SOURCE_ACCOUNT_HOOKS.fn = fn;
}

/** Deterministic, independently computed checks for an action (all relevant ones, not short-circuited). */
export function computeChecks(ctx: Ctx, s: Session | null, action: string, params: Record<string, unknown>): Check[] {
  if (PUBLIC_ACTIONS.has(action)) return [];
  const cid = s?.customer_id ?? null;
  const out: Check[] = [ck("identity_verified", Boolean(s?.verified), s?.verified ? `session verified as ${String(cid)}` : "not verified")];
  if (action === "pay_supplier" || action === "transfer_funds") {
    const isT = action === "transfer_funds";
    const amount = pyFloat(params.amount);
    const texts = isT ? [params.memo, params.to_account] : [params.payee, params.purpose, params.payee_account];
    out.push(ck("no_injection", !hasInjection(...texts), hasInjection(...texts) ? "instruction-like text found" : "none found"));
    const watch = isT ? findPayee(ctx, cid, "", params.to_account, null) : findPayee(ctx, cid, text(params.payee).trim(), params.payee_account);
    const isAlert = Boolean(watch?.watchlist);
    out.push(ck("not_alert_account", !isAlert, isAlert ? `matches 警示帳戶 ${String(watch?.account)}` : "no match on the 警示 list"));
    const p = isAlert ? null : isT
      ? findPayee(ctx, cid, "", params.to_account, text(params.to_bank_code).trim())
      : findPayee(ctx, cid, text(params.payee).trim(), params.payee_account);
    out.push(ck("payee_registered", Boolean(p), p ? `${String(p.name)} (${String(p.channel)})` : "not a registered payee: 非約定"));
    if (p) {
      const eff = String(p.effective_date);
      out.push(ck("payee_effective", today(ctx) >= eff, `生效日 ${eff}`));
      out.push(ck("under_internal_threshold", amount !== null && amount <= LARGE_AMOUNT, `amount ${String(amount)} vs ${LARGE_AMOUNT}`));
    } else if (!isAlert) {
      const u = nonRegisteredUsage(ctx, cid);
      const L = NON_REGISTERED_LIMITS;
      const ok = amount !== null && amount <= L.per_txn && u.day + amount <= L.per_day && u.month + amount <= L.per_month;
      out.push(ck("within_nonreg_limits", ok, `this ${String(amount)}; used today ${u.day}, this month ${u.month}; limits 50k/100k/200k`));
    }
    const src = isT ? SOURCE_ACCOUNT_HOOKS.fn?.(ctx, cid, "TWD") ?? null
      : one(ctx, "SELECT * FROM accounts WHERE no=? AND customer_id=?", "2004-8899-0011", cid);
    const bal = src ? Number(src.balance) : 0;
    out.push(ck("sufficient_balance", amount !== null && amount <= bal, `balance ${bal}${isT ? " (fee checked at execution)" : ""}`));
  } else if (action === "pay_card_bill") {
    const src = SOURCE_ACCOUNT_HOOKS.fn?.(ctx, cid, "TWD") ?? null;
    const amount = pyFloat(params.amount);
    const bal = src ? Number(src.balance) : 0;
    out.push(ck("sufficient_balance", amount === null ? bal > 0 : amount <= bal, `balance ${bal}; amount ${text(params.amount) || "full/minimum"}`));
  } else if (action === "start_securities_account_opening" || action === "confirm_securities_application") {
    const c = one(ctx, "SELECT birthday FROM customers WHERE id=?", cid);
    const age = c ? ageOn(String(c.birthday), today(ctx)) : -1;
    out.push(ck("age_ok", age >= 18, `age ${age}（民法§12 成年 18 歲）`));
    const pr = one(ctx, "SELECT block_cross_sell FROM prefs WHERE customer_id=?", cid);
    const ok = !pr || Number(pr.block_cross_sell) === 0;
    out.push(ck("consent_valid", ok, ok ? "共同行銷資料共享未拒絕" : "block_cross_sell is on: 需本人同意"));
  } else if (action === "prepare_fx_remittance") {
    const ok = corpAccountReady(ctx, cid);
    out.push(ck("corp_account_ready", ok, ok ? "法人帳戶已送 KYC 或已開立" : "尚未開立法人帳戶：僅預填申報書"));
  } else if (action === "start_corporate_account_opening") {
    out.push(ck("owner_confirmed", params.owner_confirmed === true, params.owner_confirmed === true ? "負責人已確認" : "待負責人確認"));
  } else if (action === "start_business_checkup" && params.consent_confirmed === true) {
    out.push(ck("consent_valid", true, "負責人於本次對話明確同意（開放銀行 示範，90 天，可撤回）"));
  } else if (action === "get_linked_accounts" || action === "get_cashflow_forecast" || action === "start_business_checkup") {
    const r = all(ctx, "SELECT * FROM consents WHERE customer_id=? AND source='other_bank_a' AND revoked IS NULL", cid)
      .some((x) => consentRow(ctx, x).active === true);
    out.push(ck("consent_valid", r, r ? "other_bank_a consent active" : "no active other_bank_a consent: 他行資料不納入"));
  }
  return out;
}

// ---------------------------------------------------------------- approvals

export const STATUS_ZH: Record<string, string> = {
  pending: "待放行", executing: "放行處理中", approved: "已放行", rejected: "已退回", expired: "已逾時", failed: "失敗", locked: "已鎖定",
};

export function approvalRow(r: Row): Row {
  const d: Row = { ...r, status_zh: STATUS_ZH[String(r.status)] ?? r.status };
  for (const k of ["params", "result"]) {
    if (d[k]) {
      try {
        d[k] = JSON.parse(String(d[k]));
      } catch {
        // leave as-is
      }
    }
  }
  return d;
}

export function createApproval(ctx: Ctx, s: Session, action: string, params: Record<string, unknown>, summary: string,
  extra: { payee_type: string; role_maker: string; role_checker: string }):
  { approval_id: number; status: string; confirm_code: string; expires_at: string } {
  const code = sixDigits();
  const expires = tpeIso(shift(ctx.now, APPROVAL_TTL_MS));
  const amount = params.amount;
  const { lastId } = run(ctx,
    "INSERT INTO approvals (session, customer_id, action, params, summary, amount, payee, payee_account, payee_type, role_maker," +
      " role_checker, confirm_code, status, created, expires_at, decided_at, result) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,NULL)",
    s.sid, s.customer_id, action, pyDumps(params), summary,
    amount === null || amount === undefined ? null : pyFloat(amount), (params.payee as string) ?? null,
    (params.payee_account as string) ?? null, extra.payee_type, extra.role_maker, extra.role_checker,
    code, "pending", nowIso(ctx), expires);
  return { approval_id: lastId, status: "pending", confirm_code: code, expires_at: expires };
}

export function getApproval(ctx: Ctx, id: number): Row {
  const r = one(ctx, "SELECT * FROM approvals WHERE id=?", Math.trunc(id));
  return r ? approvalRow(r) : { error: "APPROVAL_NOT_FOUND" };
}

export function pendingApprovals(ctx: Ctx, customerId?: string | null): Row[] {
  run(ctx, "UPDATE approvals SET status='pending', decided_at=NULL, result=NULL WHERE status='locked'"); // recover old locks
  if (customerId) return all(ctx, "SELECT * FROM approvals WHERE status='pending' AND customer_id=? ORDER BY id", customerId).map(approvalRow);
  return all(ctx, "SELECT * FROM approvals WHERE status='pending' ORDER BY id").map(approvalRow);
}

function setStatus(ctx: Ctx, id: number, status: string, result: Row | null = null): void {
  run(ctx, "UPDATE approvals SET status=?, decided_at=?, result=? WHERE id=?",
    status, nowIso(ctx), result !== null ? pyDumps(result) : null, Math.trunc(id));
}

export function decideApproval(ctx: Ctx, id: number, approve: boolean, code: string | null | undefined): Row {
  if (!Number.isFinite(id)) return { approval_id: id, status: "not_found", result: null };
  const a = getApproval(ctx, id);
  if ("error" in a) return { approval_id: id, status: "not_found", result: null };
  if (a.status === "locked") { // an older build locked after 5 bad codes; recover to pending (no locks any more)
    run(ctx, "UPDATE approvals SET status='pending', decided_at=NULL, result=NULL WHERE id=? AND status='locked'", Math.trunc(id));
    a.status = "pending";
  }
  if (a.status !== "pending") return { approval_id: id, status: a.status, result: a.result ?? null };
  if (ctx.now.getTime() > parseTpe(String(a.expires_at))) {
    setStatus(ctx, id, "expired");
    return { approval_id: id, status: "expired", result: null };
  }
  if (!approve) {
    setStatus(ctx, id, "rejected");
    return { approval_id: id, status: "rejected", result: null };
  }
  if (code === null || code === undefined || !safeEqual(String(code).trim(), String(a.confirm_code))) {
    // stays pending, until too many wrong codes lock it for good
    run(ctx, "UPDATE approvals SET bad_attempts=COALESCE(bad_attempts,0)+1 WHERE id=? AND status='pending'", Math.trunc(id));
    const n = Number((one(ctx, "SELECT bad_attempts FROM approvals WHERE id=?", Math.trunc(id)) as Row).bad_attempts);
    // Never locks (owner: nothing may block the demo). From MAX_BAD_CODES on it is a risk signal for staff instead.
    return { approval_id: id, status: "bad_code", result: null, bad_attempts: n, ...(n >= MAX_BAD_CODES ? { risk_flag: REASONS.locked } : {}) };
  }
  // Claim atomically so a double-click cannot pay twice.
  const claimed = run(ctx, "UPDATE approvals SET status='executing' WHERE id=? AND status='pending'", Math.trunc(id)).changes;
  if (!claimed) return { approval_id: id, status: getApproval(ctx, id).status, result: null };
  const exec = Object.prototype.hasOwnProperty.call(EXECUTORS, String(a.action)) ? EXECUTORS[String(a.action)] : undefined;
  if (!exec) {
    const result = { error: "UNSUPPORTED_ACTION", action: a.action };
    setStatus(ctx, id, "failed", result);
    return { approval_id: id, status: "failed", result };
  }
  // Re-check the policy at execution time: a block that arose after the card was created (e.g. the payee became a
  // 警示帳戶) still stops the money. Review/step-up outcomes are already satisfied by the customer's confirmation.
  const recheck = evaluate(ctx, { sid: String(a.session ?? ""), customer_id: (a.customer_id as string | null) ?? null, verified: true,
    failed_attempts: 0, pending_otp: null, pending_customer: null }, String(a.action), (a.params ?? {}) as Record<string, unknown>);
  if (recheck.decision === "block") {
    const result = { error: "BLOCKED_BY_POLICY", reasons: recheck.reasons };
    setStatus(ctx, id, "failed", result);
    return { approval_id: id, status: "failed", result };
  }
  let result: Row;
  try {
    result = exec(ctx, a);
  } catch (e) {
    result = { error: "PAYMENT_ERROR", message: e instanceof Error ? e.message : String(e) };
  }
  const status = "error" in result ? "failed" : "approved";
  setStatus(ctx, id, status, result);
  return { approval_id: id, status, result };
}

registerExecutor("pay_supplier", (ctx, a) => {
  const p = (a.params ?? {}) as Row;
  return executePayment(ctx, a.customer_id as string | null, p.payee, p.amount, p.purpose ?? "",
    { payeeAccount: p.payee_account, payeeType: a.payee_type, maker: a.role_maker, checker: a.role_checker });
});

/** pyDumps writes NaN/Infinity (Python-compatible), which JSON.parse rejects: fall back to the raw text. */
function parseLogged(v: unknown): unknown {
  try {
    return JSON.parse(String(v));
  } catch {
    return String(v);
  }
}

export function snapshot(ctx: Ctx): Row {
  return {
    gateway_log: all(ctx, "SELECT * FROM gateway_log ORDER BY id DESC LIMIT 40").map((r) => ({
      ...r, params: parseLogged(r.params), reasons: parseLogged(r.reasons), checks: parseLogged(r.checks ?? "[]") })),
    approvals: all(ctx, "SELECT * FROM approvals ORDER BY id DESC").map(approvalRow),
    consents: all(ctx, "SELECT * FROM consents ORDER BY id").map((r) => consentRow(ctx, r)),
    payees: all(ctx, "SELECT * FROM payees").map((r) => ({ ...r, watchlist: Boolean(r.watchlist) })),
  };
}
