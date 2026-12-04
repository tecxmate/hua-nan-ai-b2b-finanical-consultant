// Template cards: a small fixed set, chosen by CODE from the tool that ran and filled with data from its output.
// The model never picks a template or draws anything; the same tool output always gives the same card.
// Templates (one renderer each in public/cards.js): cashflow_chart, health_report, loan_precheck, fx_remittance,
// service_plan (also the case tracker), transactions_table, account_summary.
import type { Ctx, Row } from "./util.ts";
import { all, one } from "./util.ts";
import type { Session } from "./bank.ts";
import { cashflowForecast } from "./sme.ts";
import { caseForCustomer, HORIZON_DAYS } from "./journey.ts";

export type Card = { template: string; data: Row };
export const TEMPLATES = ["cashflow_chart", "health_report", "loan_precheck", "fx_remittance", "service_plan", "transactions_table", "account_summary",
  "credit_view", "external_profile", "dispute_case"];

const isObj = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);
const parse = (v: unknown): unknown => {
  try {
    return typeof v === "string" ? JSON.parse(v) : v;
  } catch {
    return null;
  }
};

function checkupChart(ctx: Ctx, cid: string | null): Card | null {
  const c = one(ctx, "SELECT checkup FROM sme_cases WHERE customer_id=? ORDER BY id DESC LIMIT 1", cid);
  const ck = parse(c?.checkup) as Row | null;
  if (!ck || !isObj(ck.scenarios)) return null;
  const sc = ck.scenarios as Row;
  return { template: "cashflow_chart", data: {
    unit: "day", horizon: HORIZON_DAYS, start_cash: ck.start_cash, as_of: ck.as_of,
    series: [{ key: "base", points: sc.base }, { key: "delay", points: sc.delay }],
    first_negative_day: ck.first_negative_day, first_negative_date: ck.first_negative_date, cash_gap: ck.cash_gap,
    lowest_day: ck.lowest_day, overdue_total: ck.overdue_total, sources: ck.sources_used, demo: true } };
}

function forecastChart(ctx: Ctx, cid: string | null): Card | null {
  const base = cashflowForecast(ctx, cid, "base");
  const delay = cashflowForecast(ctx, cid, "delay50");
  if ("error" in base || "error" in delay) return null;
  const pts = (f: Row) => [{ day: 0, balance: f.start_cash }, ...(f.monthly as Row[]).map((m) => ({ day: m.day, balance: m.balance }))];
  return { template: "cashflow_chart", data: {
    unit: "day", horizon: 90, start_cash: base.start_cash, series: [{ key: "base", points: pts(base) }, { key: "delay", points: pts(delay) }],
    first_negative_day: base.first_negative_day ?? delay.first_negative_day, cash_gap: null,
    sources: [...(base.sources as string[]).map((s) => (s === "formosa_demo_bank" ? "own" : "ob")), "calc"], demo: true } };
}

/** Where a customer's visible account data comes from: this bank and/or 他行 (Open Banking). */
function accountSources(ctx: Ctx, cid: string | null): string[] {
  const rows = all(ctx, "SELECT type FROM accounts WHERE customer_id=?", cid);
  const ext = rows.some((r) => String(r.type).includes("開放銀行")), own = rows.some((r) => !String(r.type).includes("開放銀行"));
  return [...(own ? ["own"] : []), ...(ext ? ["ob"] : [])];
}

/** 爭議帳款 tracker: the change request's status drives the steps; the disputed rows come from the bank's own txns. */
function disputeCase(ctx: Ctx, cid: string | null, output: Row): Card | null {
  if (output.status !== "PENDING_STAFF_REVIEW" || output.change_request_id == null) return null;
  const req = one(ctx, "SELECT params, status, created FROM change_requests WHERE id=?", output.change_request_id);
  if (!req) return null;
  const params = (parse(req.params) as Row | null) ?? {};
  const ids = Array.isArray(params.txn_ids) ? params.txn_ids.map(Number) : [];
  const rows = ids.map((id) => one(ctx, "SELECT t.ts, t.merchant, t.amount FROM txns t JOIN accounts a ON a.no=t.account_no WHERE t.id=? AND a.customer_id=?", id, cid))
    .filter((r): r is Row => r !== null);
  const st = String(req.status);
  const review = st === "pending" ? "current" : st === "rejected" ? "blocked" : "done";
  return { template: "dispute_case", data: {
    case_no: `D-${String(output.change_request_id).padStart(4, "0")}`, created: req.created,
    rows: rows.map((r) => ({ time: r.ts, merchant: r.merchant, amount: r.amount })),
    total: rows.reduce((t, r) => t + Math.abs(Number(r.amount)), 0),
    steps: [
      { key: "submitted", status: "done" },
      { key: "review", status: review },
      { key: "chargeback", status: review === "done" ? "current" : "todo" },
      { key: "closed", status: "todo" },
    ], demo: true } };
}

/** The card for one tool call, or null. Pure apart from reads of the same bank (forecast scenarios, the case). */
export function cardFor(ctx: Ctx, s: Session, tool: string, output: unknown): Card | null {
  if (!isObj(output) || "error" in output || output.status === "NEEDS_CONSENT") return null;
  const cid = s.customer_id;
  switch (tool) {
    case "start_business_checkup":
      return checkupChart(ctx, cid);
    case "open_dispute":
      return disputeCase(ctx, cid, output);
    case "get_cashflow_forecast":
      return forecastChart(ctx, cid);
    case "get_credit_factors":
      // The SME variant: factors and how to improve. The bank variant (grade, limit, rate band) is built only in the console.
      return { template: "credit_view", data: { variant: "sme", company: output.company, factors: output.factors, demo: true } };
    case "gather_external_profile":
      return { template: "external_profile", data: { company: output.company, ticker: output.ticker, market: output.market, market_en: output.market_en, stock: output.stock,
        financials: output.financials, registry: output.registry, signals: output.signals, demo: true } };
    case "business_health_report":
      return { template: "health_report", data: { company: output.company, as_of: output.as_of, rows: output.rows, demo: true } };
    case "precheck_sme_loan":
      return { template: "loan_precheck", data: {
        amount: output.amount, rate: output.rate, term_months: output.term_months, monthly_payment: output.monthly_payment,
        dscr_before: output.dscr_before, dscr_after: output.dscr_after, program: output.program, program_en: output.program_en, basis: output.basis,
        documents: output.documents, stages: output.stages, sources: output.sources, demo: true } };
    case "prepare_fx_remittance": {
      const f = output.form as Row | undefined;
      if (!isObj(f)) return null;
      return { template: "fx_remittance", data: {
        currency: f.結購幣別, fx_amount: f.結購金額, twd: f.等值新臺幣估算, usd: f.約當美元, rate: f.參考匯率, purpose_code: f.性質別代碼,
        purpose: f.匯款性質, basis: f.性質別依據, payee: f.受款人, country: f.受款地區國別, swift: f.SWIFT, value_date: f.預定匯出日,
        fees: f.手續費估算, thresholds: f.門檻檢核, cutoff: f.截止時間, status: output.status, sources: f.sources, en: f.en ?? null, demo: true } };
    }
    case "create_service_plan":
    case "get_service_plan":
    case "request_rm": {
      const v = isObj(output.case) ? output.case : caseForCustomer(ctx, cid);
      return v ? { template: "service_plan", data: v } : null;
    }
    case "get_transactions": {
      const rows = (output.transactions as Row[]) ?? [];
      return rows.length ? { template: "transactions_table", data: { kind: "transactions",
        rows: rows.slice(0, 8).map((r) => ({ time: r.time, merchant: r.merchant, amount: r.amount, currency: r.currency, disputed: r.disputed,
          authorized: r.status === "authorized" })),
        total_rows: rows.length, sources: accountSources(ctx, cid) } } : null;
    }
    case "get_card_statement": {
      const items = [...((output.unbilled_items as Row[]) ?? []).map((x) => ({ time: x.time, merchant: x.merchant, amount: -Number(x.amount), currency: "TWD", unbilled: true, disputed: x.disputed })),
        ...((output.last_billed_items as Row[]) ?? []).map((x) => ({ time: x.posted, merchant: x.merchant, amount: -Number(x.amount), currency: "TWD" }))];
      return { template: "transactions_table", data: { kind: "statement", card_no: output.card_no, month: output.statement_month,
        total_due: output.total_due, minimum_due: output.minimum_due, due_date: output.due_date, remaining_due: output.remaining_due,
        rows: items.slice(0, 8), total_rows: items.length, sources: ["own"], demo: true } };
    }
    case "list_accounts":
    case "get_linked_accounts": {
      const accts = (output.accounts as Row[]) ?? [];
      return accts.length ? { template: "account_summary", data: { accounts: accts.map((a) => ({ account: a.account, type: a.type,
        currency: a.currency, balance: a.balance, bank: a.bank ?? null, external: String(a.type ?? "").includes("開放銀行") })),
        total_twd: output.total_twd ?? accts.filter((a) => a.currency === "TWD").reduce((t, a) => t + Number(a.balance), 0),
        sources: accts.some((a) => String(a.type ?? "").includes("開放銀行")) ? ["own", "ob"] : ["own"] } } : null;
    }
    default:
      return null;
  }
}
