// Staff review of AI-recommended changes (CONTRACT-REVIEW.md + CONTRACT-RELIABILITY.md, domain part).
// The AI recommends; a bank employee accepts or rejects before a change takes effect. Correction rates per action
// type decide how much autonomy each action has earned.
import type { Ctx, Row } from "./util.ts";
import { all, nowIso, one, pyDumps, run } from "./util.ts";

export const SCHEMA: string[] = [
  "DROP TABLE IF EXISTS change_requests", "DROP TABLE IF EXISTS pilot_outcomes",
  `CREATE TABLE change_requests (id INTEGER PRIMARY KEY, session TEXT, customer_id TEXT, action TEXT, params TEXT,
    summary TEXT, before TEXT, after TEXT, source TEXT, gateway TEXT, status TEXT, created TEXT, reviewer TEXT,
    reviewed_at TEXT, review_note TEXT, result TEXT, checks TEXT, outcome TEXT, edits TEXT)`,
  // Simulated pilot history (模擬試行資料, 示範) so the correction-rate tile is not empty on a fresh tenant.
  "CREATE TABLE pilot_outcomes (action TEXT, outcome TEXT, n INTEGER, simulated INTEGER)",
];

export type Source = "staff_required" | "policy_review" | "protective_post_review" | "qa_sample";
export type Outcome = "accepted_as_is" | "accepted_with_edits" | "rejected";

/** Account / service changes: nothing changes until staff accept. */
export const STAFF_REQUIRED = new Set(["update_contact_preferences", "open_dispute", "renew_deposit", "request_financing_consult",
  "grant_consent", "revoke_consent"]);
/** Protective: run at once (limits liability), then staff confirm afterwards. */
export const PROTECTIVE = new Set(["freeze_card", "report_lost_debit_card"]);
/** Other writes that run on an allow decision; a deterministic sample goes to QA. */
export const QA_WRITE_ACTIONS = new Set(["draft_collection_reminder", "start_securities_account_opening",
  "submit_risk_profile", "choose_settlement_account", "handoff_to_human", "start_business_checkup", "request_rm"]);
/** Share of auto-executed writes sampled for QA (示範). */
export const QA_SAMPLE_RATE = 0.2;

export type Autonomy = "auto" | "one_click" | "human_led";
/** Autonomy tier per action type (policy table). */
export const AUTONOMY: Record<string, Autonomy> = {
  freeze_card: "auto", report_lost_debit_card: "auto", pay_card_bill: "one_click", draft_collection_reminder: "auto",
  start_securities_account_opening: "auto", submit_risk_profile: "auto", choose_settlement_account: "auto", handoff_to_human: "auto",
  update_contact_preferences: "one_click", renew_deposit: "one_click", grant_consent: "one_click", revoke_consent: "one_click",
  request_financing_consult: "one_click", transfer_funds: "one_click", pay_supplier: "one_click", terminate_deposit: "one_click",
  open_dispute: "human_led", confirm_securities_application: "human_led", securities_final_approval: "human_led",
  start_securities_account_opening_review: "human_led",
  sme_credit_review: "human_led", corporate_kyc_review: "human_led", apply_sme_loan: "human_led",
  start_corporate_account_opening: "human_led", prepare_fx_remittance: "one_click",
};

const PILOT: [string, number, number, number][] = [
  // action, accepted_as_is, accepted_with_edits, rejected  (模擬試行資料，示範)
  ["update_contact_preferences", 59, 1, 0],
  ["freeze_card", 30, 0, 0],
  ["transfer_funds", 34, 4, 2],
  ["pay_supplier", 20, 1, 1],
  ["renew_deposit", 11, 1, 0],
  ["open_dispute", 22, 2, 1],
];

export function seed(ctx: Ctx): void {
  for (const [action, ok, ed, rej] of PILOT) {
    run(ctx, "INSERT INTO pilot_outcomes VALUES (?,?,?,1)", action, "accepted_as_is", ok);
    run(ctx, "INSERT INTO pilot_outcomes VALUES (?,?,?,1)", action, "accepted_with_edits", ed);
    run(ctx, "INSERT INTO pilot_outcomes VALUES (?,?,?,1)", action, "rejected", rej);
  }
}

/** FNV-1a 32-bit. */
function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
/** Deterministic QA sampling from the session id and the session's request count. */
export function qaSampled(sid: string, n: number): boolean {
  return fnv(`${sid}:${n}`) / 0x100000000 < QA_SAMPLE_RATE;
}

export type NewRequest = {
  session: string; customer_id: string | null; action: string; params: unknown; summary: string;
  before?: unknown; after?: unknown; source: Source; gateway?: unknown; checks?: unknown; status?: string; result?: unknown;
};
export function createChangeRequest(ctx: Ctx, r: NewRequest): number {
  return run(ctx,
    "INSERT INTO change_requests (session, customer_id, action, params, summary, before, after, source, gateway, status, created, result, checks)" +
      " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    r.session, r.customer_id, r.action, pyDumps(r.params ?? {}), r.summary, pyDumps(r.before ?? null), pyDumps(r.after ?? null),
    r.source, pyDumps(r.gateway ?? null), r.status ?? "pending", nowIso(ctx), r.result === undefined ? null : pyDumps(r.result),
    pyDumps(r.checks ?? []),
  ).lastId;
}

const JSON_FIELDS = ["params", "before", "after", "gateway", "result", "checks", "edits"];
export function crRow(r: Row): Row {
  const d: Row = { ...r };
  for (const k of JSON_FIELDS) {
    if (typeof d[k] === "string") {
      try {
        d[k] = JSON.parse(d[k] as string);
      } catch {
        // keep the raw text
      }
    }
  }
  return d;
}
export function getChangeRequest(ctx: Ctx, id: number): Row | null {
  const r = one(ctx, "SELECT * FROM change_requests WHERE id=?", Math.trunc(id));
  return r ? crRow(r) : null;
}
export function listChangeRequests(ctx: Ctx, status?: string | null): Row[] {
  const rows = status
    ? all(ctx, "SELECT * FROM change_requests WHERE status=? ORDER BY id DESC", status)
    : all(ctx, "SELECT * FROM change_requests ORDER BY id DESC");
  return rows.map(crRow);
}
export function finishChangeRequest(ctx: Ctx, id: number, f: { status: string; reviewer: string; note: string | null; result?: unknown;
  outcome: Outcome; edits?: unknown }): void {
  run(ctx, "UPDATE change_requests SET status=?, reviewer=?, reviewed_at=?, review_note=?, result=?, outcome=?, edits=? WHERE id=?",
    f.status, f.reviewer, nowIso(ctx), f.note, f.result === undefined ? null : pyDumps(f.result), f.outcome,
    f.edits === undefined ? null : pyDumps(f.edits), Math.trunc(id));
}

/** Correction rate and autonomy recommendation per action type (live outcomes + simulated pilot rows). */
export function correctionStats(ctx: Ctx): Row[] {
  const by = new Map<string, { live: Record<string, number>; sim: Record<string, number> }>();
  const get = (a: string) => {
    if (!by.has(a)) by.set(a, { live: {}, sim: {} });
    return by.get(a) as { live: Record<string, number>; sim: Record<string, number> };
  };
  for (const r of all(ctx, "SELECT action, outcome, count(*) AS n FROM change_requests WHERE outcome IS NOT NULL GROUP BY action, outcome")) {
    const e = get(String(r.action));
    e.live[String(r.outcome)] = (e.live[String(r.outcome)] ?? 0) + Number(r.n);
  }
  for (const r of all(ctx, "SELECT action, outcome, n FROM pilot_outcomes")) {
    const e = get(String(r.action));
    e.sim[String(r.outcome)] = (e.sim[String(r.outcome)] ?? 0) + Number(r.n);
  }
  const out: Row[] = [];
  for (const [action, e] of [...by.entries()].sort((x, y) => x[0].localeCompare(y[0]))) {
    const n = (k: string) => (e.live[k] ?? 0) + (e.sim[k] ?? 0);
    const asIs = n("accepted_as_is");
    const edited = n("accepted_with_edits");
    const rejected = n("rejected");
    const decided = asIs + edited + rejected;
    const rate = decided ? (edited + rejected) / decided : 0;
    const simDecided = Object.values(e.sim).reduce((t, x) => t + x, 0);
    const recommendation = decided >= 20 && rate < 0.02 ? "可提升自主層級"
      : rate > 0.10 ? "應降低自主層級" : "維持現行自主層級";
    out.push({ action, decided, accepted_as_is: asIs, accepted_with_edits: edited, rejected,
      correction_rate: Math.round(rate * 10000) / 10000, autonomy: AUTONOMY[action] ?? "human_led", recommendation,
      simulated: simDecided > 0, simulated_decided: simDecided, live_decided: decided - simDecided,
      simulated_label: simDecided > 0 ? "模擬試行資料（示範）" : null });
  }
  return out;
}
