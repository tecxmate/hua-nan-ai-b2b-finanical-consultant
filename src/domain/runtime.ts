/**
 * One execution path for every tool call, whoever makes it (port of runtime.py).
 *
 * The Claude loop, the HTTP tool API (/api/tools/*) and MCP all call `execute()`. So an external voice agent
 * gets exactly the same Trust Gateway as our own: the model proposes, the gateway decides, the customer approves
 * in a separate channel, and everything is audited.
 *
 * ---------------------------------------------------------------- Db ADAPTER CONTRACT (read before writing one)
 * The domain is pure TS over this tiny interface, so it runs in the BankDO (ctx.storage.sql) and in Node tests
 * (node:sqlite DatabaseSync). Adapters MUST:
 *   all(sql, ...params)  -> array of plain row objects (column name -> value). Used for every SELECT.
 *   run(sql, ...params)  -> { lastId, changes } for INSERT / UPDATE / DELETE / DDL.
 *     - lastId:  obtained INSIDE the adapter by running `SELECT last_insert_rowid() AS id` right after the
 *                statement (the domain never uses RETURNING). Only meaningful after an INSERT.
 *     - changes: rows written by that statement. The approval "claim" (UPDATE ... WHERE status='pending')
 *                relies on this being 0 when nothing matched — it is what prevents double execution.
 *   Durable Object adapter:
 *     all: (sql, ...p) => ctx.storage.sql.exec(sql, ...p).toArray()
 *     run: (sql, ...p) => { const c = ctx.storage.sql.exec(sql, ...p); c.toArray();   // drain the cursor
 *                           const id = ctx.storage.sql.exec("SELECT last_insert_rowid() AS id").one().id;
 *                           return { lastId: Number(id), changes: c.rowsWritten }; }
 *   node:sqlite adapter (see test/sqlite-adapter.mjs):
 *     all: db.prepare(sql).all(...p);  run: r = db.prepare(sql).run(...p) then
 *          { lastId: Number(db.prepare("SELECT last_insert_rowid() AS id").get().id), changes: Number(r.changes) }
 * SQL rules the domain follows: `?` placeholders only; one statement per call (resetAll runs each DROP/CREATE
 * separately); no RETURNING; booleans stored as 0/1; params are only null / number / string.
 * All timestamps are naive Asia/Taipei wall-clock ISO strings ("YYYY-MM-DDTHH:MM:SS"), as the Python demo wrote.
 * Every exported function takes an optional `now` (default `new Date()`); seed dates are relative to it.
 */
import type { Ctx, Db, Row } from "./util.ts";
import { addDays, all, digits, fmt0, mustInt, one, pyDumps, pyFloat, run, shift, text, tpeIso } from "./util.ts";
import * as bank from "./bank.ts";
import * as gw from "./gateway.ts";
import * as sme from "./sme.ts";
import * as retail from "./retail.ts";
import * as sec from "./securities.ts";
import * as jr from "./journey.ts";
import * as custom from "./custom.ts";
import * as cr from "./credit.ts";
import * as ext from "./external.ts";
import { cardFor as buildCard } from "./cards.ts";
import * as rv from "./review.ts";
import { ACTION_ZH } from "./labels.ts";

export type { Db, Row } from "./util.ts";
export type Check = { id: string; label_zh: string; label_en: string; pass: boolean; detail: string };
export type Decision = { decision: "allow" | "step_up" | "review" | "block"; risk: "low" | "medium" | "high"; reasons: string[];
  policy_version: string; checks: Check[] };
export type Approval = { approval_id: number; status: string; confirm_code: string; expires_at: string; summary: string; amount: number; payee: string;
  // Maker/checker (經辦/放行) additions; status stays "pending" (= 待放行) so existing clients keep working.
  status_zh: string; role_maker: string; role_checker: string; payee_type: "registered" | "non_registered" | null; payee_account: string | null };

export { TOOL_DEFS, SYSTEM_PROMPT, VOICE_PROMPT, toSpeech } from "./tools.ts";

const TOOLS: Record<string, bank.Tool> = { ...bank.TOOLS, ...sme.TOOLS, ...retail.TOOLS, ...sec.TOOLS, ...jr.TOOLS, ...cr.TOOLS, ...ext.TOOLS };
/** Names of every tool the runtime can run. */
export const TOOL_NAMES: string[] = Object.keys(TOOLS);

gw.setOwnAccountFn(bank.ownAccount);
bank.setNewCustomerHook(jr.createCustomerOnTheFly);

const ROLE_MAKER = "AI 經辦";
const ctxOf = (db: Db, now?: Date): Ctx => ({ db, now: now ?? new Date() });
type A = Record<string, unknown>;


// Human-readable summary for staff (was a Python-style dict repr).
const FIELD_ZH: Record<string, string> = {
  block_email: "拒絕 Email 行銷", block_sms: "拒絕簡訊行銷", block_app_push: "拒絕 App 推播行銷", block_line: "拒絕 LINE 行銷",
  block_messenger: "拒絕 Messenger 行銷", block_cross_sell: "拒絕共同行銷資料共享", amount: "金額", payee: "收款人",
  purpose: "用途", deposit_id: "定存", term_months: "期數(月)", source: "資料來源", scopes: "範圍", txn_ids: "交易",
  description: "說明", card_no: "卡號", reason: "原因", to_bank_code: "銀行代碼", to_account: "收款帳號", memo: "附言", note: "備註",
  changes: "變更", payee_account: "收款帳號", application_id: "申請編號", account_id: "帳號", answers: "問卷答案",
  invoice_ids: "發票", tone: "語氣", customer_confirmed: "客戶已確認", mode: "方式", summary: "摘要",
};
const readable = (v: unknown): string =>
  v === true ? "是" : v === false ? "否" : Array.isArray(v) ? v.map(readable).join("、")
  : v && typeof v === "object" ? Object.entries(v as Record<string, unknown>).map(([k, x]) => `${FIELD_ZH[k] ?? k}：${readable(x)}`).join("；")
  : typeof v === "number" ? (Number.isFinite(v) ? v.toLocaleString("en-US") : "（無效數字）") : String(v ?? "");
const describe = (name: string, a: A) => `${ACTION_ZH[name] ?? name}｜${readable(a)}`;

const STAFF_MESSAGE = "此項已送行員審核：審核通過後才會生效，結果會通知客戶。請向客戶說明。 " +
  "Sent to a bank officer for review; nothing takes effect until it is approved, and the customer will be notified.";

/** 放行者 (checker): the business owner (「負責人 王大明」) for SME customers, otherwise the customer themself. */
function checkerName(ctx: Ctx, customerId: string | null): string {
  const r = one(ctx, "SELECT name FROM customers WHERE id=?", customerId);
  const name = String(r?.name ?? "");
  const m = /負責人\s*([^）)]+)/.exec(name);
  return m ? m[1].trim() : name || "客戶本人";
}

/** Turns a validated tool pre-result into the customer's confirmation card (code only on the card). */
function makeCard(ctx: Ctx, s: bank.Session, name: string, pre: Row): { output: Row; approval: Approval } {
  const checker = checkerName(ctx, s.customer_id);
  const roles = { role_maker: ROLE_MAKER, role_checker: checker };
  if (name === "pay_supplier") {
    // Maker/checker: the AI is 經辦 (maker) and only creates the transaction; the owner 放行s it (checker).
    const params = (pre.params as A) ?? { payee: pre.payee, amount: pre.amount, purpose: pre.purpose };
    const payeeType = gw.payeeType(ctx, s.customer_id, params);
    const summary = `付款 ${String(params.payee)} NT$${fmt0(pyFloat(params.amount ?? 0) ?? 0)}（${String(params.purpose ?? "")}）` +
      `｜${payeeType === "registered" ? "約定轉帳" : "非約定轉帳"}｜經辦：AI 助理｜待放行：${checker}`;
    const card = gw.createApproval(ctx, s, name, params, summary, { payee_type: payeeType, ...roles });
    const approval: Approval = { ...card, status_zh: "待放行", summary, amount: params.amount as number, payee: params.payee as string,
      ...roles, payee_type: payeeType, payee_account: (params.payee_account as string) ?? null };
    // The 交易確認碼 goes to the human's app card only, never into the model's context.
    const output = { status: "PENDING_CUSTOMER_APPROVAL", status_zh: "待放行", approval_id: card.approval_id, ...roles,
      payee_type: payeeType === "registered" ? "約定轉帳" : "非約定轉帳",
      message: "交易已由 AI 經辦建立，狀態「待放行」。交易確認碼已送至負責人的行動銀行 App，請負責人核對金額與收款帳戶後，" +
        "以行動認證／憑證放行。AI 經辦無法放行。 The transaction was created by the AI (maker) and awaits release by the " +
        "owner (checker) in the banking app with the transaction confirmation code. You cannot release it yourself." };
    return { output, approval };
  }
  const params = pre.params as A;
  const c = pre.card as Row;
  const summary = `${String(c.summary)}｜經辦：AI 助理｜待交易確認：${checker}`;
  const payeeType = (c.payee_type as "registered" | "non_registered" | null) ?? null;
  const card = gw.createApproval(ctx, s, name, params, summary, { payee_type: payeeType as string, ...roles });
  const approval: Approval = { ...card, status_zh: String(c.status_zh ?? "待交易確認"), summary, amount: params.amount as number,
    payee: params.payee as string, ...roles, payee_type: payeeType, payee_account: (params.payee_account as string) ?? null };
  const output = { status: "PENDING_CUSTOMER_APPROVAL", status_zh: approval.status_zh, approval_id: card.approval_id, ...roles,
    ...(c.output as Row), message: c.message };
  return { output, approval };
}

/** Before/after preview of an account/service change, validating it without changing anything. */
function preview(ctx: Ctx, s: bank.Session, name: string, a: A): { before: unknown; after: unknown } | Row {
  const cid = s.customer_id;
  if (name === "update_contact_preferences") {
    const r = one(ctx, "SELECT * FROM prefs WHERE customer_id=?", cid);
    if (!r) return { error: "NO_PREFERENCES" };
    const keys = Object.keys(r).filter((k) => k.startsWith("block_"));
    const changes = (a.changes && typeof a.changes === "object" ? a.changes : {}) as A;
    if (Object.keys(changes).some((k) => !keys.includes(k))) return { error: "UNKNOWN_CHANNEL", allowed: [...keys].sort() };
    const before: A = {};
    for (const k of keys) before[k] = Boolean(r[k]);
    const after: A = { ...before };
    for (const [k, v] of Object.entries(changes)) after[k] = Boolean(v);
    return { before, after };
  }
  if (name === "open_dispute") {
    const ids = (Array.isArray(a.txn_ids) ? a.txn_ids : []).map((t) => mustInt(t));
    const own = ids.map((id) => one(ctx, "SELECT t.id, t.disputed, t.amount, t.merchant FROM txns t JOIN accounts a ON a.no=t.account_no WHERE t.id=? AND a.customer_id=?", id, cid))
      .filter((x): x is Row => x !== null);
    if (!own.length) return { error: "NO_MATCHING_TRANSACTIONS" };
    const held = bank.preauthIds(ctx, cid, ids);
    if (held.length) return bank.preauthError(held);
    return { before: own.map((t) => ({ txn_id: t.id, merchant: t.merchant, amount: t.amount, disputed: Boolean(t.disputed) })),
      after: own.map((t) => ({ txn_id: t.id, merchant: t.merchant, amount: t.amount, disputed: true, ticket: "爭議帳款 (high)" })) };
  }
  if (name === "renew_deposit") {
    const plan = retail.renewPlan(ctx, s, a);
    return "error" in plan ? plan : { before: plan.before, after: plan.after };
  }
  if (name === "request_financing_consult") {
    const amt = pyFloat(a.amount);
    if (amt === null) return { error: "BAD_ARGUMENTS", message: "amount must be a number" };
    return { before: null, after: { ticket: `週轉金諮詢 NT$${fmt0(amt)}`, queue: "SME Relationship Manager" } };
  }
  if (name === "grant_consent" || name === "revoke_consent") {
    const src = text(a.source);
    if (src !== sme.OTHER_BANK_A_SOURCE && !(name === "revoke_consent" && src === jr.PLATFORM_SOURCE)) {
      return { error: "UNKNOWN_SOURCE", allowed: name === "revoke_consent" ? [sme.OTHER_BANK_A_SOURCE, jr.PLATFORM_SOURCE] : [sme.OTHER_BANK_A_SOURCE] };
    }
    const active = all(ctx, "SELECT id, scopes, purpose, granted, expires FROM consents WHERE customer_id=? AND source=? AND revoked IS NULL", cid, src);
    if (name === "revoke_consent") return { before: active, after: [] };
    const scopes = Array.isArray(a.scopes) ? a.scopes.map(String) : [];
    if (!scopes.length || scopes.some((x) => !["balances", "transactions"].includes(x))) return { error: "BAD_SCOPES", allowed: ["balances", "transactions"] };
    return { before: active, after: [{ source: src, scopes, purpose: a.purpose, expires: tpeIso(shift(ctx.now, 365 * 86400000)) }] };
  }
  return { before: null, after: a };
}

/** Drop + create + seed every domain table (and clear sessions). Dates relative to `now`, Taipei. */
export function resetAll(db: Db, now?: Date): void {
  const ctx = ctxOf(db, now);
  for (const stmt of [...bank.SCHEMA, ...gw.SCHEMA, ...sme.SCHEMA, ...retail.SCHEMA, ...sec.SCHEMA, ...jr.SCHEMA, ...cr.SCHEMA, ...rv.SCHEMA]) run(ctx, stmt);
  bank.seed(ctx);
  sme.seed(ctx);
  jr.seed(ctx);
  ext.seed(ctx);
  cr.seed(ctx);
  gw.seed(ctx);
  retail.seed(ctx);
  rv.seed(ctx);
}

/** Returns {output: what the model sees, gateway: decision, approval: card for the human's app or null}. */
export function execute(db: Db, sid: string, name: string, args: Record<string, unknown>, now?: Date):
  { output: unknown; gateway: Decision; approval: Approval | null } {
  const ctx = ctxOf(db, now);
  const a: A = { ...(args && typeof args === "object" && !Array.isArray(args) ? args : {}) };
  const s = bank.loadSession(ctx, sid);
  const decision = gw.evaluate(ctx, s, name, a);
  let approval: Approval | null = null;
  let output: unknown;
  const cr = (source: rv.Source, extra: Partial<rv.NewRequest> = {}) => rv.createChangeRequest(ctx, {
    session: s.sid, customer_id: s.customer_id, action: name, params: a, summary: describe(name, a),
    source, gateway: decision, checks: decision.checks, ...extra });
  if (decision.decision === "block") {
    // Blocked: logged (gateway_log + audit), no change request.
    output = { error: "BLOCKED_BY_POLICY", reasons: decision.reasons,
      message: "The Trust Gateway blocked this action. Tell the customer why in plain words; do not retry." };
    bank.audit(ctx, s.sid, s.customer_id, name, a, "BLOCKED_BY_POLICY");
  } else if (decision.decision === "review") {
    // High risk: nothing executes from the chat. A bank officer reviews it (policy_review change request).
    const id = cr("policy_review", { summary: `${describe(name, a)}｜送審原因：${decision.reasons.join("；")}`, before: null, after: a });
    bank.audit(ctx, s.sid, s.customer_id, name, a, "PENDING_STAFF_REVIEW");
    output = { status: "PENDING_STAFF_REVIEW", change_request_id: id, reasons: decision.reasons, message: STAFF_MESSAGE };
  } else if (decision.decision === "step_up" && gw.APPROVAL_ACTIONS.has(name)) {
    const pre = bank.runToolFrom(ctx, TOOLS, s, name, a); // validates + normalises params, never executes
    if ("error" in pre || pre.needs !== "gateway") {
      output = pre;
    } else {
      ({ output, approval } = makeCard(ctx, s, name, pre));
    }
  } else if (rv.STAFF_REQUIRED.has(name)) {
    const t = TOOLS[name];
    const bad = bank.checkArgs(t, name, a);
    let pv: Row | { before: unknown; after: unknown };
    try {
      pv = bad ?? preview(ctx, s, name, a);
    } catch (e) {
      pv = { error: "BAD_ARGUMENTS", message: e instanceof Error ? e.message : String(e) };
    }
    if ("error" in pv) {
      output = pv;
      bank.audit(ctx, s.sid, s.customer_id, name, a, String((pv as Row).error));
    } else {
      const id = cr("staff_required", { before: pv.before, after: pv.after });
      bank.audit(ctx, s.sid, s.customer_id, name, a, "PENDING_STAFF_REVIEW");
      output = { status: "PENDING_STAFF_REVIEW", change_request_id: id, message: STAFF_MESSAGE };
    }
  } else {
    const out = bank.runToolFrom(ctx, TOOLS, s, name, a);
    output = out;
    const ok = !("error" in out) && out.needs_consent !== true;
    if (ok && rv.PROTECTIVE.has(name)) {
      const id = cr("protective_post_review", { before: null, after: out });
      output = { ...out, change_request_id: id,
        staff_review: "保護性措施已立即生效，並送行員事後覆核。 Took effect immediately to protect the customer; a bank officer will confirm it." };
    } else if (ok && rv.QA_WRITE_ACTIONS.has(name)) {
      const n = Number((one(ctx, "SELECT count(*) AS n FROM gateway_log WHERE session=?", s.sid) as Row).n);
      if (rv.qaSampled(s.sid, n)) cr("qa_sample", { status: "executed", before: null, after: out, result: out });
    }
  }
  bank.saveSession(ctx, s);
  return { output, gateway: decision, approval };
}

export function sessionState(db: Db, sid: string): { verified: boolean; customer_id: string | null } {
  const s = bank.loadSession(ctxOf(db), sid);
  return { verified: s.verified, customer_id: s.customer_id };
}

/** True while an SMS code was sent and not yet confirmed (the customer app shows the simulated SMS again). */
export function otpPending(db: Db, sid: string): boolean {
  return !!bank.loadSession(ctxOf(db), sid).pending_otp;
}

/** Same keys as Python GET /api/console, plus the retail/review views. Approvals WITHOUT confirm_code. */
export function consoleSnapshot(db: Db, now?: Date): Record<string, unknown> {
  const ctx = ctxOf(db, now);
  const snap: Record<string, unknown> = { ...bank.consoleSnapshot(ctx), ...gw.snapshot(ctx), ...retail.snapshot(ctx) };
  snap.approvals = (snap.approvals as Row[]).map(({ confirm_code: _drop, ...rest }) => rest);
  snap.sme = sme.snapshot(ctx);
  snap.securities_applications = sec.snapshot(ctx);
  // Bank-side only: the console (staff route) gets the grade, limit and rate band; customer/MCP paths never do.
  snap.opportunities = jr.opportunities(ctx);
  snap.sme_cases = jr.snapshot(ctx).map((v) => ({ ...v, credit: cr.creditAssessment(ctx, v.customer_id as string) }));
  snap.change_requests = rv.listChangeRequests(ctx);
  return snap;
}

export function decideApproval(db: Db, id: number, approve: boolean, code: string | null, now?: Date): Record<string, unknown> {
  return gw.decideApproval(ctxOf(db, now), Number(id), approve, code);
}

/** Pending approvals INCLUDING confirm_code — only for the customer's banking-app view. */
export function pendingApprovals(db: Db, customerId?: string | null): Row[] {
  return gw.pendingApprovals(ctxOf(db), customerId ?? null);
}

/** The template card for a tool call (chosen by code from the tool, filled from its output), or null. */
export function cardFor(db: Db, sid: string, tool: string, output: unknown, now?: Date): { template: string; data: Record<string, unknown> } | null {
  const ctx = ctxOf(db, now);
  return buildCard(ctx, bank.loadSession(ctx, sid), tool, output);
}

/** A test customer built from a few choices on /new (src/domain/custom.ts). Returns its sign-in details. */
export function createCustom(db: Db, kind: "business" | "personal", answers: unknown, now?: Date): Record<string, unknown> {
  return custom.createCustom(ctxOf(db, now), kind, answers) as unknown as Record<string, unknown>;
}

/** The SME case tracker (service plan + step statuses) for a session's verified customer, or null. */
export function caseForSession(db: Db, sid: string, now?: Date): Record<string, unknown> | null {
  const ctx = ctxOf(db, now);
  const s = bank.loadSession(ctx, sid);
  return s.verified ? jr.caseForCustomer(ctx, s.customer_id) : null;
}

export function cashflowForecast(db: Db, customerId: string, scenario: string, now?: Date): Record<string, unknown> {
  return sme.cashflowForecast(ctxOf(db, now), customerId, scenario);
}

// ---------------------------------------------------------------- staff review (CONTRACT-REVIEW / -RELIABILITY)

/** Change requests, newest first, JSON fields parsed. */
export function listChangeRequests(db: Db, status?: string | null): Row[] {
  return rv.listChangeRequests(ctxOf(db), status ?? null);
}

/** Correction rate, autonomy tier and recommendation per action type (simulated pilot rows labelled). */
export function correctionStats(db: Db): Row[] {
  return rv.correctionStats(ctxOf(db));
}

/** Fields a reviewer may correct on an internal step (the credit officer edits the AI-drafted 徵信摘要 and the amount). */
const INTERNAL_EDITABLE: Record<string, string[]> = { sme_credit_review: ["amount", "credit_memo"] };

const INTERNAL_EXECUTORS: Record<string, (ctx: Ctx, params: Row, customerId: string | null) => Row> = {
  securities_final_approval: (ctx, p, cid) => sec.finalApprove(ctx, p, cid),
  sme_credit_review: (ctx, p, cid) => jr.creditApprove(ctx, p, cid),
  corporate_kyc_review: (ctx, p, cid) => jr.kycApprove(ctx, p, cid),
};

/**
 * Staff decision on a change request. Accept executes the action (staff_required), creates the customer's
 * 交易確認/放行 card (policy_review on a customer-authorised money action; returned without the code), or just
 * confirms (protective_post_review, qa_sample). `edits` (partial params) are re-evaluated by the gateway first and
 * can never get past a block.
 */
export function decideChangeRequest(db: Db, id: number, accept: boolean, reviewer: string, note: string | null, now?: Date,
  edits?: Record<string, unknown> | null, opts?: { flags?: string[] }): Record<string, unknown> {
  const ctx = ctxOf(db, now);
  if (!Number.isFinite(Number(id))) return { change_request_id: id, status: "not_found", result: null };
  const crq = rv.getChangeRequest(ctx, Number(id));
  if (!crq) return { change_request_id: id, status: "not_found", result: null };
  const who = reviewer && String(reviewer).trim() ? String(reviewer).trim() : "行員";
  const isQa = crq.source === "qa_sample";
  const decidable = crq.status === "pending" || (isQa && !crq.outcome);
  if (!decidable) return { change_request_id: id, status: crq.status, outcome: crq.outcome ?? null, result: crq.result ?? null };
  const hasEdits = Boolean(edits && typeof edits === "object" && Object.keys(edits).length);
  if (!accept) {
    const status = isQa ? "executed" : "rejected";
    if (!isQa && run(ctx, "UPDATE change_requests SET status='rejected' WHERE id=? AND status='pending'", id).changes === 0) {
      return { change_request_id: id, status: rv.getChangeRequest(ctx, id)?.status, result: null };
    }
    rv.finishChangeRequest(ctx, id, { status, reviewer: who, note, outcome: "rejected", result: isQa ? crq.result : null });
    return { change_request_id: id, status, outcome: "rejected", result: isQa ? crq.result : null };
  }
  if (isQa || crq.source === "protective_post_review") {
    if (hasEdits) return { change_request_id: id, status: crq.status, error: "EDITS_NOT_APPLICABLE" };
    const status = isQa ? "executed" : "accepted";
    if (!isQa && run(ctx, "UPDATE change_requests SET status='accepted' WHERE id=? AND status='pending'", id).changes === 0) {
      return { change_request_id: id, status: rv.getChangeRequest(ctx, id)?.status, result: null };
    }
    rv.finishChangeRequest(ctx, id, { status, reviewer: who, note, outcome: "accepted_as_is", result: crq.result ?? crq.after });
    return { change_request_id: id, status, outcome: "accepted_as_is", result: crq.result ?? crq.after };
  }
  // Execute as the customer's session at request time (the customer was verified when the AI recommended it).
  const loaded = bank.loadSession(ctx, String(crq.session));
  const s: bank.Session = { ...loaded, verified: true, customer_id: (crq.customer_id as string | null) ?? loaded.customer_id };
  const action = String(crq.action);
  let params = (crq.params ?? {}) as A;
  let gateway: unknown = undefined;
  const internal = Object.prototype.hasOwnProperty.call(INTERNAL_EXECUTORS, action);
  if (hasEdits) {
    // Only the action's own parameters may be corrected; internal steps (e.g. securities final approval) take none.
    const t = Object.prototype.hasOwnProperty.call(TOOLS, action) ? TOOLS[action] : undefined;
    const allowed = internal ? (INTERNAL_EDITABLE[action] ?? []) : t ? [...t.required, ...t.optional] : [];
    const bad = Object.keys(edits as A).filter((k) => !allowed.includes(k));
    if (bad.length) return { change_request_id: id, status: "pending", error: "EDIT_NOT_ALLOWED", fields: bad };
    params = { ...params, ...(edits as A) };
  }
  if (!internal) {
    // Always re-run the gateway on what will execute: neither an edit nor the passage of time can get past a block.
    const d = gw.evaluate(ctx, s, action, params);
    gateway = d;
    if (d.decision === "block") {
      return { change_request_id: id, status: "pending", error: hasEdits ? "EDIT_BLOCKED" : "BLOCKED_ON_REVIEW", gateway: d };
    }
  }
  // 分層核決權限 (示範): a tiered request executes only once every required role has signed. Each accept is one sign-off.
  const tier0 = params.tier as Row | undefined;
  if (tier0 && Array.isArray(tier0.required_signoffs)) {
    const flags = [...new Set([...(((tier0.flags as string[]) ?? [])), ...((opts?.flags ?? []))])];
    const tier = cr.approvalTier(Number(params.amount), String(tier0.grade ?? "C"), Number(tier0.suggested_limit ?? 0), flags, tier0.guarantee_eligible !== false);
    const need = (tier.required_signoffs as Row[]).map((x) => String(x.role));
    const signed = (((params.signoffs as Row[]) ?? [])).slice();
    const RANK: Record<string, number> = { officer: 1, manager: 2, committee: 3 };
    const role = cr.signoffRole(who);
    // A senior role may fill a junior slot that is still open (a manager can sign a T1 alone), never the reverse.
    const open = need.filter((x) => !signed.some((s2) => s2.role === x));
    const slot = open.includes(role) ? role : open.filter((x) => RANK[x] < RANK[role]).pop();
    if (!slot) {
      return { change_request_id: id, status: "pending", error: signed.some((s2) => s2.role === role) ? "ALREADY_SIGNED" : "ROLE_NOT_SUFFICIENT",
        role, remaining: open, tier: tier.tier };
    }
    signed.push({ role: slot, signed_by_role: role, reviewer: who, at: tpeIso(ctx.now), ...(note ? { note } : {}), ...(hasEdits ? { edits } : {}) });
    params = { ...params, tier, signoffs: signed };
    const remaining = need.filter((x) => !signed.some((s2) => s2.role === x));
    run(ctx, "UPDATE change_requests SET params=? WHERE id=? AND status='pending'", pyDumps(params), id);
    if (remaining.length) return { change_request_id: id, status: "pending", signed_off: slot, signoffs: signed, remaining, tier: tier.tier };
  }
  if (run(ctx, "UPDATE change_requests SET status='accepted' WHERE id=? AND status='pending'", id).changes === 0) {
    return { change_request_id: id, status: rv.getChangeRequest(ctx, id)?.status, result: null };
  }
  const outcome = hasEdits || (((params.signoffs as Row[]) ?? []).some((x) => x.edits)) ? "accepted_with_edits" : "accepted_as_is";
  const fin = (status: string, result: unknown, extra: Row = {}) => {
    rv.finishChangeRequest(ctx, id, { status, reviewer: who, note, outcome, result, edits: hasEdits ? edits : undefined });
    if (hasEdits) run(ctx, "UPDATE change_requests SET params=? WHERE id=?", pyDumps(params), id);
    return { change_request_id: id, status, outcome, result, ...(gateway && hasEdits ? { gateway } : {}), ...extra };
  };
  try {
    if (Object.prototype.hasOwnProperty.call(INTERNAL_EXECUTORS, action)) {
      const r = INTERNAL_EXECUTORS[action](ctx, params, (crq.customer_id as string | null) ?? null);
      return fin("error" in r ? "failed" : "executed", r);
    }
    if (crq.source === "policy_review" && gw.APPROVAL_ACTIONS.has(action)) {
      const pre = bank.runToolFrom(ctx, TOOLS, s, action, params);
      if ("error" in pre || pre.needs !== "gateway") return fin("failed", pre);
      const { approval } = makeCard(ctx, s, action, pre);
      const { confirm_code: _code, ...card } = approval;
      return fin("accepted", { approval_id: approval.approval_id, summary: approval.summary, status: "pending" }, { approval: card });
    }
    const r = bank.runToolFrom(ctx, TOOLS, s, action, params);
    return fin("error" in r ? "failed" : "executed", r);
  } catch (e) {
    return fin("failed", { error: "EXECUTION_ERROR", message: e instanceof Error ? e.message : String(e) });
  }
}
void addDays; void digits;
export const approvalTier = cr.approvalTier;
export const signoffRole = cr.signoffRole;
