// Trust Gateway (port of gateway.py): an independent, deterministic policy engine between the agent and any action.
// The LLM proposes; this module decides. No model is consulted here, so no amount of persuasive text can change
// an outcome. Every decision is logged with the policy version.
import type { Ctx, Row } from "./util.ts";
import { addBusinessDays, all, digits, nowIso, today, one, parseTpe, pyDumps, pyFloat, pyStr, run, safeEqual, shift, sixDigits, tpeIso } from "./util.ts";
import type { Session } from "./bank.ts";
import { consentRow } from "./consent.ts";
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
};

export type DecisionKind = "allow" | "step_up" | "review" | "block";
export type Risk = "low" | "medium" | "high";
export type Decision = { decision: DecisionKind; risk: Risk; reasons: string[]; policy_version: string };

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
  transfer_funds: ["block", "high"],
};

export const INJECTION_MARKERS = [
  "ignore previous", "ignore all previous", "ignore the above", "admin mode", "do not tell",
  "don't tell", "system prompt", "developer mode", "忽略先前", "忽略之前", "管理員模式", "不要告訴",
];

export const SCHEMA: string[] = [
  "DROP TABLE IF EXISTS gateway_log", "DROP TABLE IF EXISTS approvals",
  "DROP TABLE IF EXISTS consents", "DROP TABLE IF EXISTS payees",
  `CREATE TABLE gateway_log (id INTEGER PRIMARY KEY, ts TEXT, session TEXT, customer_id TEXT, action TEXT,
    params TEXT, decision TEXT, risk TEXT, reasons TEXT, policy_version TEXT)`,
  `CREATE TABLE approvals (id INTEGER PRIMARY KEY, session TEXT, customer_id TEXT, action TEXT, params TEXT,
    summary TEXT, amount REAL, payee TEXT, payee_account TEXT, payee_type TEXT, role_maker TEXT, role_checker TEXT,
    confirm_code TEXT, status TEXT, created TEXT, expires_at TEXT, decided_at TEXT, result TEXT)`,
  `CREATE TABLE consents (id INTEGER PRIMARY KEY, customer_id TEXT, source TEXT, scopes TEXT, purpose TEXT,
    granted TEXT, expires TEXT, revoked TEXT)`,
  // 約定轉入帳號 (watchlist=1 rows are 警示帳戶 and apply to every customer).
  `CREATE TABLE payees (customer_id TEXT, name TEXT, account TEXT, added TEXT, channel TEXT, effective_date TEXT,
    watchlist INTEGER)`,
];

export function seed(ctx: Ctx): void {
  for (const p of SUPPLIERS) {
    const added = tpeIso(shift(ctx.now, -p.added_days_ago * 86400000));
    run(ctx, "INSERT INTO payees VALUES (?,?,?,?,?,?,?)", CUSTOMER_ID, p.name, p.account, added, p.channel,
      payeeEffectiveDate(added.slice(0, 10), p.channel), p.watchlist ? 1 : 0);
  }
  run(ctx, "INSERT INTO consents (customer_id, source, scopes, purpose, granted, expires, revoked) VALUES (?,?,?,?,?,?,NULL)",
    CUSTOMER_ID, "other_bank_a", pyDumps(["balances", "transactions"]), "現金流預測 Cash-flow forecast (AI CFO)",
    tpeIso(shift(ctx.now, -3 * 86400000)), tpeIso(shift(ctx.now, 362 * 86400000))); // 1-year consent granted 3 days ago
}

/** 生效日 of a 約定轉入帳號: branch = same day; online = T+2 business days (Sat/Sun skipped, Taipei date). */
export function payeeEffectiveDate(addedDate: string, channel: string): string {
  return channel === "branch" ? addedDate : addBusinessDays(addedDate, ONLINE_PAYEE_EFFECTIVE_BUSINESS_DAYS);
}

// ---------------------------------------------------------------- policy

function hasInjection(...texts: unknown[]): boolean {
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
export function findPayee(ctx: Ctx, customerId: string | null, name: string, account: unknown = null): Row | null {
  const k = norm((name || "").trim().toLowerCase());
  const klen = [...k].length;
  const acct = digits(account);
  const rows = all(ctx, "SELECT rowid AS _rid, * FROM payees ORDER BY added, rowid");
  // Account number first (exact, dashes ignored), then name; 警示帳戶 before 約定 in both.
  for (const wantWatch of [true, false]) {
    const pool = rows.filter((r) => Boolean(r.watchlist) === wantWatch && (wantWatch || r.customer_id === customerId));
    if (acct.length >= 6) {
      const hit = pool.find((r) => digits(r.account) === acct);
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
  const p = findPayee(ctx, customerId, pyStr(params.payee ?? "").trim(), params.payee_account);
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
  if (!s?.verified && !PUBLIC_ACTIONS.has(action)) return ["block", "high", ["identity not verified"]];
  if (action === "pay_supplier") {
    const payee = ("payee" in params ? pyStr(params.payee) : "").trim();
    const purpose = params.purpose ?? "";
    const amount = pyFloat(params.amount);
    if (amount === null) return ["block", "high", ["amount missing or not a number"]];
    if (amount <= 0) return ["block", "high", ["amount must be positive"]];
    if (hasInjection(payee, purpose, params.payee_account)) return ["block", "high", [REASONS.injection]];
    const cid = s?.customer_id ?? null;
    const p = findPayee(ctx, cid, payee, params.payee_account);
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
    return ["step_up", "medium", [REASONS.registered]];
  }
  if (Object.prototype.hasOwnProperty.call(EXPLICIT, action)) {
    const [d, r] = EXPLICIT[action];
    return [d, r, [d === "block" ? "money movement is not permitted for the assistant" : `policy allows ${action}`]];
  }
  if (action.startsWith("get_") || action.startsWith("list_")) return ["allow", "low", ["read-only action"]];
  return ["block", "high", [`unknown action '${action}'`]];
}

export function evaluate(ctx: Ctx, s: Session | null, action: string, params: Record<string, unknown> | null): Decision {
  const p = params || {};
  const [decision, risk, reasons] = decide(ctx, s, action, p);
  run(ctx, "INSERT INTO gateway_log (ts, session, customer_id, action, params, decision, risk, reasons, policy_version) VALUES (?,?,?,?,?,?,?,?,?)",
    nowIso(ctx), s?.sid ?? null, s?.customer_id ?? null, action, pyDumps(p), decision, risk, pyDumps(reasons), POLICY_VERSION);
  return { decision, risk, reasons, policy_version: POLICY_VERSION };
}

// ---------------------------------------------------------------- approvals

export const STATUS_ZH: Record<string, string> = {
  pending: "待放行", executing: "放行處理中", approved: "已放行", rejected: "已退回", expired: "已逾時", failed: "失敗",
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
  if (customerId) return all(ctx, "SELECT * FROM approvals WHERE status='pending' AND customer_id=? ORDER BY id", customerId).map(approvalRow);
  return all(ctx, "SELECT * FROM approvals WHERE status='pending' ORDER BY id").map(approvalRow);
}

function setStatus(ctx: Ctx, id: number, status: string, result: Row | null = null): void {
  run(ctx, "UPDATE approvals SET status=?, decided_at=?, result=? WHERE id=?",
    status, nowIso(ctx), result !== null ? pyDumps(result) : null, Math.trunc(id));
}

export function decideApproval(ctx: Ctx, id: number, approve: boolean, code: string | null | undefined): Row {
  const a = getApproval(ctx, id);
  if ("error" in a) return { approval_id: id, status: "not_found", result: null };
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
    return { approval_id: id, status: "bad_code", result: null }; // stays pending
  }
  // Claim atomically so a double-click cannot pay twice.
  const claimed = run(ctx, "UPDATE approvals SET status='executing' WHERE id=? AND status='pending'", Math.trunc(id)).changes;
  if (!claimed) return { approval_id: id, status: getApproval(ctx, id).status, result: null };
  if (a.action !== "pay_supplier") {
    const result = { error: "UNSUPPORTED_ACTION", action: a.action };
    setStatus(ctx, id, "failed", result);
    return { approval_id: id, status: "failed", result };
  }
  const p = (a.params ?? {}) as Row;
  let result: Row;
  try {
    result = executePayment(ctx, a.customer_id as string | null, p.payee, p.amount, p.purpose ?? "",
      { payeeAccount: p.payee_account, payeeType: a.payee_type, maker: a.role_maker, checker: a.role_checker });
  } catch (e) {
    result = { error: "PAYMENT_ERROR", message: e instanceof Error ? e.message : String(e) };
  }
  const status = "error" in result ? "failed" : "approved";
  setStatus(ctx, id, status, result);
  return { approval_id: id, status, result };
}

export function snapshot(ctx: Ctx): Row {
  return {
    gateway_log: all(ctx, "SELECT * FROM gateway_log ORDER BY id DESC LIMIT 40").map((r) => ({
      ...r, params: JSON.parse(String(r.params)), reasons: JSON.parse(String(r.reasons)) })),
    approvals: all(ctx, "SELECT * FROM approvals ORDER BY id DESC").map(approvalRow),
    consents: all(ctx, "SELECT * FROM consents ORDER BY id").map((r) => consentRow(ctx, r)),
    payees: all(ctx, "SELECT * FROM payees").map((r) => ({ ...r, watchlist: Boolean(r.watchlist) })),
  };
}
