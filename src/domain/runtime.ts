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
import { pyRepr, pyFloat, fmt0, one, run } from "./util.ts";
import * as bank from "./bank.ts";
import * as gw from "./gateway.ts";
import * as sme from "./sme.ts";

export type { Db, Row } from "./util.ts";
export type Decision = { decision: "allow" | "step_up" | "review" | "block"; risk: "low" | "medium" | "high"; reasons: string[]; policy_version: string };
export type Approval = { approval_id: number; status: string; confirm_code: string; expires_at: string; summary: string; amount: number; payee: string;
  // Maker/checker (經辦/放行) additions; status stays "pending" (= 待放行) so existing clients keep working.
  status_zh: string; role_maker: string; role_checker: string; payee_type: "registered" | "non_registered"; payee_account: string | null };

export { TOOL_DEFS, SYSTEM_PROMPT, VOICE_PROMPT, toSpeech } from "./tools.ts";

const TOOLS: Record<string, bank.Tool> = { ...bank.TOOLS, ...sme.TOOLS };
/** Names of every tool the runtime can run (24). */
export const TOOL_NAMES: string[] = Object.keys(TOOLS);

const ROLE_MAKER = "AI 經辦";

/** 放行者 (checker): the business owner, e.g. 「負責人 王大明」 from 「福爾摩沙精密有限公司（負責人 王大明）」. */
function checkerName(ctx: Ctx, customerId: string | null): string {
  const r = one(ctx, "SELECT name FROM customers WHERE id=?", customerId);
  const name = String(r?.name ?? "");
  const m = /負責人\s*([^）)]+)/.exec(name);
  return m ? m[1].trim() : name || "客戶本人";
}

const ctxOf = (db: Db, now?: Date): Ctx => ({ db, now: now ?? new Date() });

/** Drop + create + seed bank, gateway and SME data (and clear sessions). Dates relative to `now`, Taipei. */
export function resetAll(db: Db, now?: Date): void {
  const ctx = ctxOf(db, now);
  for (const stmt of [...bank.SCHEMA, ...gw.SCHEMA, ...sme.SCHEMA]) run(ctx, stmt);
  bank.seed(ctx);
  sme.seed(ctx);
  gw.seed(ctx);
}

/** Returns {output: what the model sees, gateway: decision, approval: card for the human's app or null}. */
export function execute(db: Db, sid: string, name: string, args: Record<string, unknown>, now?: Date):
  { output: unknown; gateway: Decision; approval: Approval | null } {
  const ctx = ctxOf(db, now);
  const a: Record<string, unknown> = { ...(args && typeof args === "object" && !Array.isArray(args) ? args : {}) };
  const s = bank.loadSession(ctx, sid);
  const decision = gw.evaluate(ctx, s, name, a);
  let approval: Approval | null = null;
  let output: unknown;
  if (decision.decision === "block") {
    output = { error: "BLOCKED_BY_POLICY", reasons: decision.reasons,
      message: "The Trust Gateway blocked this action. Tell the customer why in plain words; do not retry." };
    bank.audit(ctx, s.sid, s.customer_id, name, a, "BLOCKED_BY_POLICY");
  } else if (decision.decision === "review") {
    // High risk (new payee, large amount): nothing executes from the chat. A bank officer reviews it.
    const t = bank.runToolFrom(ctx, TOOLS, s, "handoff_to_human", {
      reason: "officer_review", summary: `${name} ${pyRepr(a)} — gateway: ${decision.reasons.join("; ")}` });
    output = { status: "SENT_FOR_OFFICER_REVIEW", ticket_id: t.ticket_id ?? null, reasons: decision.reasons,
      message: "Not executed. A bank officer will review it and call the customer. Explain the reason in plain words." };
  } else if (decision.decision === "step_up" && name === "pay_supplier") {
    const pre = bank.runToolFrom(ctx, TOOLS, s, name, a); // validates + normalises params, never pays
    if ("error" in pre) {
      output = pre;
    } else {
      const params = (pre.params as Record<string, unknown>) ?? { payee: pre.payee, amount: pre.amount, purpose: pre.purpose };
      // Maker/checker: the AI is 經辦 (maker) and only creates the transaction; the owner 放行s it (checker).
      const checker = checkerName(ctx, s.customer_id);
      const payeeType = gw.payeeType(ctx, s.customer_id, params);
      const summary = `付款 ${String(params.payee)} NT$${fmt0(pyFloat(params.amount ?? 0) ?? 0)}（${String(params.purpose ?? "")}）` +
        `｜${payeeType === "registered" ? "約定轉帳" : "非約定轉帳"}｜經辦：AI 助理｜待放行：${checker}`;
      const roles = { role_maker: ROLE_MAKER, role_checker: checker };
      const card = gw.createApproval(ctx, s, name, params, summary, { payee_type: payeeType, ...roles });
      approval = { ...card, status_zh: "待放行", summary, amount: params.amount as number, payee: params.payee as string,
        ...roles, payee_type: payeeType, payee_account: (params.payee_account as string) ?? null };
      // The 交易確認碼 goes to the human's app card only, never into the model's context.
      output = { status: "PENDING_CUSTOMER_APPROVAL", status_zh: "待放行", approval_id: card.approval_id, ...roles,
        payee_type: payeeType === "registered" ? "約定轉帳" : "非約定轉帳",
        message: "交易已由 AI 經辦建立，狀態「待放行」。交易確認碼已送至負責人的行動銀行 App，請負責人核對金額與收款帳戶後，" +
          "以行動認證／憑證放行。AI 經辦無法放行。 The transaction was created by the AI (maker) and awaits release by the " +
          "owner (checker) in the banking app with the transaction confirmation code. You cannot release it yourself." };
    }
  } else {
    output = bank.runToolFrom(ctx, TOOLS, s, name, a);
  }
  bank.saveSession(ctx, s);
  return { output, gateway: decision, approval };
}

export function sessionState(db: Db, sid: string): { verified: boolean; customer_id: string | null } {
  const s = bank.loadSession(ctxOf(db), sid);
  return { verified: s.verified, customer_id: s.customer_id };
}

/** Same keys as Python GET /api/console. Approvals WITHOUT confirm_code (that belongs on the customer's app card). */
export function consoleSnapshot(db: Db, now?: Date): Record<string, unknown> {
  const ctx = ctxOf(db, now);
  const snap: Record<string, unknown> = { ...bank.consoleSnapshot(ctx), ...gw.snapshot(ctx) };
  snap.approvals = (snap.approvals as Row[]).map(({ confirm_code: _drop, ...rest }) => rest);
  snap.sme = sme.snapshot(ctx);
  return snap;
}

export function decideApproval(db: Db, id: number, approve: boolean, code: string | null, now?: Date): Record<string, unknown> {
  return gw.decideApproval(ctxOf(db, now), Number(id), approve, code);
}

/** Pending approvals INCLUDING confirm_code — only for the customer's banking-app view. */
export function pendingApprovals(db: Db, customerId?: string | null): Row[] {
  return gw.pendingApprovals(ctxOf(db), customerId ?? null);
}

export function cashflowForecast(db: Db, customerId: string, scenario: string, now?: Date): Record<string, unknown> {
  return sme.cashflowForecast(ctxOf(db, now), customerId, scenario);
}
