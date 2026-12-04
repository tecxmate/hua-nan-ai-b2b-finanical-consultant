// Retail (personal banking) money features: transfers, credit-card bill, time-deposit termination/renewal,
// debit-card loss report. Fictional bank (code 999); figures marked 示範 are samples, not a real tariff.
import type { Ctx, Row } from "./util.ts";
import { addDays, all, daysBetween, digits, fmt0, isAmount, badAmount, mustInt, nowIso, one, run, shift, text, today, tpeIso } from "./util.ts";
import type { Session, Tool } from "./bank.ts";
import { BANK_CODE, isExternal, maskAcct, needVerified, ownAccount } from "./bank.ts";
import { findPayee, payeeEffectiveDate, registerExecutor } from "./gateway.ts";

type A = Record<string, unknown>;

export const SCHEMA: string[] = [
  "DROP TABLE IF EXISTS statements", "DROP TABLE IF EXISTS statement_items", "DROP TABLE IF EXISTS transfers",
  `CREATE TABLE statements (id INTEGER PRIMARY KEY, customer_id TEXT, card_no TEXT, month TEXT, statement_date TEXT,
    due_date TEXT, total_due REAL, minimum_due REAL, paid REAL DEFAULT 0, revolving_rate REAL)`,
  "CREATE TABLE statement_items (id INTEGER PRIMARY KEY, statement_id INTEGER, posted TEXT, merchant TEXT, amount REAL)",
  `CREATE TABLE transfers (id INTEGER PRIMARY KEY, customer_id TEXT, from_account TEXT, to_bank_code TEXT, to_account TEXT,
    payee_name TEXT, payee_type TEXT, amount REAL, fee REAL, memo TEXT, ts TEXT, maker TEXT, checker TEXT)`,
];

/** Retail 約定轉入帳號. */
export const RETAIL_PAYEES = [
  { customer_id: "C001", name: "林媽媽", bank_code: "999", account: "1001-5566-0001", channel: "branch", added_days_ago: 200 },
  { customer_id: "C001", name: "某房東", bank_code: "812", account: "8120-3344-5566", channel: "online", added_days_ago: 1 },
  { customer_id: "C002", name: "陳爸爸", bank_code: "999", account: "1002-8899-0002", channel: "branch", added_days_ago: 300 },
];

/** 循環信用 annual rate shown to customers (示範; 銀行法§47-1 caps it at 15%). */
export const REVOLVING_RATE = 14.88;
/** 牌告利率 for renewals (示範), % p.a. by term in months. */
export const BOARD_RATES: Record<string, Record<number, number>> = {
  TWD: { 1: 1.205, 3: 1.36, 6: 1.585, 9: 1.65, 12: 1.72, 24: 1.725, 36: 1.725 },
  USD: { 1: 4.0, 3: 4.1, 6: 4.05, 12: 3.9 },
};
export const DEBIT_LOSS_FEE = 50; // 示範金額

export function seed(ctx: Ctx): void {
  for (const p of RETAIL_PAYEES) {
    const added = tpeIso(shift(ctx.now, -p.added_days_ago * 86400000));
    run(ctx, "INSERT INTO payees VALUES (?,?,?,?,?,?,?,?)", p.customer_id, p.name, p.account, added, p.channel,
      payeeEffectiveDate(added.slice(0, 10), p.channel), 0, p.bank_code);
  }
  const T = today(ctx);
  const stmtDate = addDays(T, -10);
  const items: [number, string, number][] = [
    [-40, "中華電信 電信費", 1_299], [-33, "誠品書店", 2_450], [-25, "Booking.com 訂房", 18_600],
    [-18, "好市多 Costco", 6_820], [-12, "台灣大車隊", 385],
  ];
  const total = items.reduce((t, i) => t + i[2], 0);
  const { lastId } = run(ctx,
    "INSERT INTO statements (customer_id, card_no, month, statement_date, due_date, total_due, minimum_due, paid, revolving_rate) VALUES (?,?,?,?,?,?,?,?,?)",
    "C001", "4562-****-****-8812", stmtDate.slice(0, 7), stmtDate, addDays(T, 10), total, minimumDue(total), 0, REVOLVING_RATE);
  for (const [d, m, amt] of items) {
    run(ctx, "INSERT INTO statement_items (statement_id, posted, merchant, amount) VALUES (?,?,?,?)", lastId, addDays(T, d), m, amt);
  }
}

/** 最低應繳金額 (示範): 10% of this period's purchases, at least NT$1,000 (or the total if smaller). */
export function minimumDue(total: number): number {
  return Math.min(total, Math.max(1_000, Math.ceil(total * 0.1)));
}

/** 跨行轉帳手續費 (common fee schedule, 示範): same bank free; other bank: the day's first ≤500 free, ≤1,000 NT$10, else NT$15. */
export function transferFee(ctx: Ctx, customerId: string | null, bankCode: string, amount: number): number {
  if (bankCode === BANK_CODE) return 0;
  if (amount <= 500) {
    const used = one(ctx, "SELECT count(*) AS n FROM transfers WHERE customer_id=? AND to_bank_code<>? AND amount<=500 AND fee=0 AND substr(ts,1,10)=?",
      customerId, BANK_CODE, today(ctx)) as Row;
    if (Number(used.n) === 0) return 0;
  }
  return amount <= 1_000 ? 10 : 15;
}
const FEE_NOTE = "手續費依跨行轉帳收費標準（示範，common fee schedule）：本行互轉免費；跨行每日首筆 NT$500 以下免費，NT$501–1,000 收 NT$10，以上收 NT$15。";

// ---------------------------------------------------------------- transfers

/** An account this bank holds, by number (dashes ignored). */
function internalAccount(ctx: Ctx, acct: string): Row | null {
  const d = digits(acct);
  return all(ctx, "SELECT * FROM accounts").find((r) => digits(r.no) === d) ?? null;
}

function transferFunds(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  if (!isAmount(a.amount)) return badAmount();
  const amount = a.amount;
  const bank = text(a.to_bank_code).trim();
  const acct = text(a.to_account).trim();
  if (!/^\d{3}$/.test(bank)) return { error: "BAD_BANK_CODE", message: "銀行代碼須為 3 位數字。" };
  if (digits(acct).length < 10 || digits(acct).length > 16) return { error: "BAD_ACCOUNT", message: "收款帳號須為 10–16 位數字。" };
  const src = ownAccount(ctx, s.customer_id, "TWD");
  if (!src) return { error: "NO_TWD_ACCOUNT" };
  if (bank === BANK_CODE && digits(acct) === digits(src.no)) return { error: "SAME_ACCOUNT", message: "轉出與轉入帳戶相同。" };
  const internal = bank === BANK_CODE ? internalAccount(ctx, acct) : null;
  if (internal && (internal.currency !== "TWD" || isExternal(internal))) {
    return { error: "NOT_TWD_ACCOUNT", message: "收款帳戶非本行新臺幣帳戶，請改用外匯服務。" };
  }
  const p = findPayee(ctx, s.customer_id, "", acct, bank);
  const registered = Boolean(p && !p.watchlist);
  const fee = transferFee(ctx, s.customer_id, bank, amount);
  if (amount + fee > Number(src.balance)) {
    return { error: "INSUFFICIENT_FUNDS", balance: src.balance, amount, fee, message: "轉帳金額加手續費超過可用餘額。" };
  }
  const memo = text(a.memo);
  const label = registered ? "約定轉帳" : "非約定轉帳";
  const payeeName = registered ? String(p?.name) : `${bank}-${maskAcct(acct)}`;
  // quoted_fee: what the customer confirms; execution never charges more than this.
  const params = { to_bank_code: bank, to_account: acct, amount, memo, payee: payeeName, payee_account: acct, quoted_fee: fee };
  return {
    needs: "gateway", action: "transfer_funds", params,
    card: {
      summary: `轉帳 NT$${fmt0(amount)} 至 ${bank} ${acct}${registered ? `（${payeeName}）` : ""}｜${label}｜手續費 NT$${fmt0(fee)}（示範）`,
      payee_type: registered ? "registered" : "non_registered",
      status_zh: "待交易確認",
      output: { transfer_type: label, fee, fee_note: FEE_NOTE, from_account: maskAcct(String(src.no)),
        to: `${bank} ${maskAcct(acct)}${registered ? `（${payeeName}）` : ""}`, amount },
      message: `已建立${label}（金額 NT$${fmt0(amount)}，手續費 NT$${fmt0(fee)}），狀態「待交易確認」。交易確認碼已送至客戶本人的行動銀行 App，` +
        "請客戶核對收款帳號與金額後以行動認證確認；AI 經辦無法放行。 The transfer awaits the customer's own confirmation in the app.",
    },
  };
}

function executeTransfer(ctx: Ctx, a: Row): Row {
  const p = (a.params ?? {}) as Row;
  const cid = a.customer_id as string | null;
  const amount = Number(p.amount);
  const bank = String(p.to_bank_code);
  const src = ownAccount(ctx, cid, "TWD");
  if (!src) return { error: "NO_TWD_ACCOUNT" };
  const quoted = Number(p.quoted_fee);
  const fee = Math.min(transferFee(ctx, cid, bank, amount), Number.isFinite(quoted) ? quoted : Infinity);
  if (!isAmount(amount)) return badAmount();
  if (amount + fee > Number(src.balance)) return { error: "INSUFFICIENT_FUNDS", balance: src.balance, amount, fee };
  const dest = bank === BANK_CODE ? internalAccount(ctx, String(p.to_account)) : null;
  if (dest && (dest.currency !== "TWD" || isExternal(dest) || dest.no === src.no)) return { error: "NOT_TWD_ACCOUNT" };
  run(ctx, "UPDATE accounts SET balance=balance-? WHERE no=?", amount + fee, src.no);
  const ts = nowIso(ctx);
  const { lastId } = run(ctx,
    "INSERT INTO transfers (customer_id, from_account, to_bank_code, to_account, payee_name, payee_type, amount, fee, memo, ts, maker, checker) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    cid, src.no, bank, p.to_account, p.payee, a.payee_type, amount, fee, p.memo ?? "", ts, a.role_maker, a.role_checker);
  run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
    src.no, ts, -amount, "TWD", `轉出 to ${bank}-${String(p.to_account)}`, "transfer-out", p.memo ?? "");
  if (dest) {
    // Same-bank transfer to an account we hold: credit it, so money is conserved inside the bank.
    run(ctx, "UPDATE accounts SET balance=balance+? WHERE no=?", amount, dest.no);
    run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
      dest.no, ts, amount, "TWD", `轉入 from ${BANK_CODE}-${String(src.no)}`, "transfer-in", p.memo ?? "");
  }
  if (fee > 0) {
    run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
      src.no, ts, -fee, "TWD", "跨行轉帳手續費（示範）", "fee", "");
  }
  const bal = (one(ctx, "SELECT balance FROM accounts WHERE no=?", src.no) as Row).balance;
  return { transfer_id: lastId, status: "transferred", transfer_type: a.payee_type === "registered" ? "約定轉帳" : "非約定轉帳",
    to: `${bank} ${maskAcct(String(p.to_account))}`, amount, fee, fee_note: FEE_NOTE, from_account: maskAcct(String(src.no)),
    balance_after: bal, audit_note: `AI 產出，經 ${String(a.role_checker)} 交易確認` };
}

// ---------------------------------------------------------------- credit-card bill

function latestStatement(ctx: Ctx, customerId: string | null, cardNo: unknown): Row | null {
  if (cardNo !== undefined && cardNo !== null && cardNo !== "") {
    return one(ctx, "SELECT * FROM statements WHERE customer_id=? AND card_no=? ORDER BY statement_date DESC LIMIT 1", customerId, String(cardNo));
  }
  return one(ctx, "SELECT * FROM statements WHERE customer_id=? ORDER BY statement_date DESC LIMIT 1", customerId);
}

function getCardStatement(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  const st = latestStatement(ctx, s.customer_id, a.card_no);
  if (!st) return { error: "NO_STATEMENT" };
  const unbilled = all(ctx,
    "SELECT t.* FROM txns t JOIN accounts a ON a.no=t.account_no WHERE a.customer_id=? AND t.channel LIKE 'card%' AND t.status='posted' AND t.ts>? ORDER BY t.ts",
    s.customer_id, String(st.statement_date) + "T23:59:59");
  const items = all(ctx, "SELECT posted, merchant, amount FROM statement_items WHERE statement_id=? ORDER BY posted DESC LIMIT 3", st.id);
  const remaining = Number(st.total_due) - Number(st.paid);
  return {
    card_no: st.card_no, statement_month: st.month, statement_date: st.statement_date,
    total_due: st.total_due, minimum_due: st.minimum_due, paid: st.paid, remaining_due: remaining,
    minimum_remaining: Math.max(0, Number(st.minimum_due) - Number(st.paid)),
    due_date: st.due_date, days_to_due: daysBetween(today(ctx), String(st.due_date)),
    unbilled_amount: unbilled.reduce((t, x) => t + Math.abs(Number(x.amount)), 0),
    unbilled_items: unbilled.map((x) => ({ time: x.ts, merchant: x.merchant, amount: Math.abs(Number(x.amount)), disputed: Boolean(x.disputed) })),
    last_billed_items: items,
    labels: { statement_month: "帳單月份", total_due: "本期應繳總額", minimum_due: "最低應繳金額", due_date: "繳款截止日", unbilled_amount: "未出帳金額" },
    note: "示範帳單。未出帳消費將列入下期帳單；爭議中之帳款可申請暫緩繳交。",
  };
}

/** Resolves "full" / "minimum" / a number against the statement; validates against the due amount and the balance. */
function billQuote(ctx: Ctx, customerId: string | null, cardNo: unknown, amountIn: unknown): Row {
  const st = latestStatement(ctx, customerId, cardNo);
  if (!st) return { error: "NO_STATEMENT" };
  const remaining = Number(st.total_due) - Number(st.paid);
  const minRemaining = Math.max(0, Number(st.minimum_due) - Number(st.paid));
  let amount: number;
  if (amountIn === "full") amount = remaining;
  else if (amountIn === "minimum") amount = minRemaining;
  else if (isAmount(amountIn)) amount = amountIn;
  else return { ...badAmount(), allowed: ["<number>", "full", "minimum"] };
  if (!(amount > 0)) return { error: "NOTHING_DUE", remaining_due: remaining };
  if (amount > remaining) return { error: "AMOUNT_EXCEEDS_DUE", remaining_due: remaining };
  const src = ownAccount(ctx, customerId, "TWD");
  if (!src) return { error: "NO_TWD_ACCOUNT" };
  if (amount > Number(src.balance)) return { error: "INSUFFICIENT_FUNDS", balance: src.balance };
  return { st, amount, remaining, minRemaining, src };
}

function billNotes(left: number, amount: number, minRemaining: number): Row {
  const out: Row = {};
  if (left > 0) {
    out.revolving_note = `未繳清餘額 NT$${fmt0(left)} 將動用循環信用並計收循環利息（示範年利率 ${REVOLVING_RATE}%，法定上限 15%）。` +
      "僅繳最低應繳金額可避免逾期違約金，但未繳部分仍會計收循環利息。";
    if (amount < minRemaining) out.late_fee_note = `本次繳款低於最低應繳金額（尚差 NT$${fmt0(minRemaining - amount)}），繳款截止日後未補足可能計收違約金（示範）。`;
  }
  return out;
}

function payCardBill(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  const q = billQuote(ctx, s.customer_id, a.card_no, a.amount);
  if ("error" in q) return q;
  const st = q.st as Row;
  const amount = Number(q.amount);
  const src = q.src as Row;
  const label = a.amount === "full" ? "（全額）" : a.amount === "minimum" ? "（最低應繳）" : "";
  const params = { card_no: st.card_no, amount, payee: `信用卡帳款 ${String(st.card_no)}`, payee_account: String(src.no) };
  return {
    needs: "gateway", action: "pay_card_bill", params,
    card: {
      summary: `繳納信用卡帳款 ${String(st.card_no)} NT$${fmt0(amount)}${label}｜由 ${maskAcct(String(src.no))} 扣款`,
      payee_type: null, status_zh: "待交易確認",
      output: { card_no: st.card_no, statement_month: st.month, amount, remaining_after: Number(q.remaining) - amount,
        from_account: maskAcct(String(src.no)), ...billNotes(Number(q.remaining) - amount, amount, Number(q.minRemaining)) },
      message: `已建立信用卡繳款（NT$${fmt0(amount)}），狀態「待交易確認」。請客戶本人於 App 以交易確認碼確認後才會扣款；AI 經辦無法確認。`,
    },
  };
}

function executeCardBill(ctx: Ctx, a: Row): Row {
  const p = (a.params ?? {}) as Row;
  const q = billQuote(ctx, a.customer_id as string | null, p.card_no, p.amount);
  if ("error" in q) return q;
  const st = q.st as Row;
  const amount = Number(q.amount);
  const src = q.src as Row;
  run(ctx, "UPDATE accounts SET balance=balance-? WHERE no=?", amount, src.no);
  run(ctx, "UPDATE statements SET paid=paid+? WHERE id=?", amount, st.id);
  run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
    src.no, nowIso(ctx), -amount, "TWD", `信用卡帳款 ${String(st.card_no)}`, "card-bill-payment", "");
  const left = Number(q.remaining) - amount;
  return { status: "paid", card_no: st.card_no, statement_month: st.month, paid: amount, remaining_due: left,
    from_account: maskAcct(String(src.no)), balance_after: (one(ctx, "SELECT balance FROM accounts WHERE no=?", src.no) as Row).balance,
    ...billNotes(left, amount, Number(q.minRemaining)) };
}

// ---------------------------------------------------------------- time deposits

/** Whole months from `start` to `end` (YYYY-MM-DD). */
export function fullMonths(start: string, end: string): number {
  const m = (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + (Number(end.slice(5, 7)) - Number(start.slice(5, 7)));
  return Math.max(0, m - (end.slice(8) < start.slice(8) ? 1 : 0));
}
export function addMonths(date: string, n: number): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + n;
  const ny = y + Math.floor(m / 12);
  const nm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const d = Math.min(Number(date.slice(8, 10)), last);
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const TAX_NOTE = "利息所得併入個人綜合所得稅申報，適用儲蓄投資特別扣除額；單筆利息達一定金額者依規定扣繳並計收二代健保補充保費（示範說明，實際依稅法規定）。";

function ownDeposit(ctx: Ctx, s: Session, id: unknown): Row | null {
  return one(ctx, "SELECT * FROM deposits WHERE id=? AND customer_id=?", text(id), s.customer_id);
}

function terminationQuote(ctx: Ctx, d: Row): Row {
  const months = fullMonths(String(d.start), today(ctx));
  const raw = Number(d.principal) * (Number(d.rate) / 100) * 0.8 * months / 12;
  const interest = d.currency === "TWD" ? Math.round(raw) : Math.round(raw * 100) / 100;
  return { months, interest, rate_applied: Math.round(Number(d.rate) * 0.8 * 1000) / 1000 };
}

function terminateDeposit(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  const d = ownDeposit(ctx, s, a.deposit_id);
  if (!d) return { error: "DEPOSIT_NOT_FOUND" };
  if (d.status !== "active") return { error: "DEPOSIT_NOT_ACTIVE", status: d.status };
  const acct = ownAccount(ctx, s.customer_id, String(d.currency));
  if (!acct) return { error: "NO_ACCOUNT_IN_CURRENCY", currency: d.currency };
  const q = terminationQuote(ctx, d);
  const ccy = d.currency === "TWD" ? "NT$" : `${String(d.currency)} `;
  const params = { deposit_id: d.id, amount: Number(d.principal), payee: String(d.id), payee_account: String(acct.no) };
  return {
    needs: "gateway", action: "terminate_deposit", params,
    card: {
      summary: `定存中途解約 ${String(d.id)} 本金 ${ccy}${fmt0(Number(d.principal))}（已存 ${q.months} 個整月，${String(d.rate)}% × 八折）` +
        `預估利息 ${ccy}${q.interest} 轉入 ${maskAcct(String(acct.no))}`,
      payee_type: null, status_zh: "待交易確認",
      output: { deposit_id: d.id, currency: d.currency, principal: d.principal, full_months: q.months, rate_applied: q.rate_applied,
        estimated_interest: q.interest, credit_to: maskAcct(String(acct.no)), tax_note: TAX_NOTE },
      message: "定存中途解約已建立，狀態「待交易確認」：按實際存期之整月數、原約定利率八折計息。請客戶本人於 App 以交易確認碼確認；AI 經辦無法確認。",
    },
  };
}

function executeTermination(ctx: Ctx, a: Row): Row {
  const p = (a.params ?? {}) as Row;
  const d = one(ctx, "SELECT * FROM deposits WHERE id=? AND customer_id=?", String(p.deposit_id), a.customer_id as string);
  if (!d) return { error: "DEPOSIT_NOT_FOUND" };
  if (d.status !== "active") return { error: "DEPOSIT_NOT_ACTIVE", status: d.status };
  const acct = ownAccount(ctx, a.customer_id as string, String(d.currency));
  if (!acct) return { error: "NO_ACCOUNT_IN_CURRENCY" };
  const q = terminationQuote(ctx, d);
  const credit = Number(d.principal) + Number(q.interest);
  run(ctx, "UPDATE deposits SET status='terminated' WHERE id=?", d.id);
  run(ctx, "UPDATE accounts SET balance=balance+? WHERE no=?", credit, acct.no);
  run(ctx, "INSERT INTO txns (account_no, ts, amount, currency, merchant, channel, memo) VALUES (?,?,?,?,?,?,?)",
    acct.no, nowIso(ctx), credit, d.currency, `定存中途解約 ${String(d.id)}`, "td-termination", "");
  return { status: "terminated", deposit_id: d.id, currency: d.currency, principal: d.principal, full_months: q.months,
    rate_applied: q.rate_applied, interest: q.interest, credited: credit, credit_to: maskAcct(String(acct.no)),
    balance_after: (one(ctx, "SELECT balance FROM accounts WHERE no=?", acct.no) as Row).balance, tax_note: TAX_NOTE };
}

/** What renew_deposit would do (also used for the staff change-request preview). */
export function renewPlan(ctx: Ctx, s: Session, a: A): Row {
  const d = ownDeposit(ctx, s, a.deposit_id);
  if (!d) return { error: "DEPOSIT_NOT_FOUND" };
  if (d.status !== "active") return { error: "DEPOSIT_NOT_ACTIVE", status: d.status };
  const before = { auto_renew: Boolean(d.auto_renew), maturity: d.maturity, rate: d.rate, term_months: d.term_months,
    renewal_term_months: d.renewal_term_months ?? null, renewal_rate: d.renewal_rate ?? null };
  if (a.term_months === undefined || a.term_months === null) {
    return { deposit: d, before, after: { ...before, auto_renew: !d.auto_renew }, mode: "toggle" };
  }
  const term = mustInt(a.term_months);
  const board = BOARD_RATES[String(d.currency)] ?? {};
  if (!(term in board)) return { error: "BAD_TERM", allowed_term_months: Object.keys(board).map(Number) };
  const matured = today(ctx) >= String(d.maturity);
  if (matured) {
    const start = String(d.maturity);
    return { deposit: d, before, mode: "renew_now",
      after: { ...before, start, maturity: addMonths(start, term), rate: board[term], term_months: term, auto_renew: before.auto_renew } };
  }
  return { deposit: d, before, mode: "renew_at_maturity",
    after: { ...before, auto_renew: true, renewal_term_months: term, renewal_rate: board[term] } };
}

function renewDeposit(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  const plan = renewPlan(ctx, s, a);
  if ("error" in plan) return plan;
  const d = plan.deposit as Row;
  const after = plan.after as Row;
  if (plan.mode === "renew_now") {
    run(ctx, "UPDATE deposits SET start=?, maturity=?, rate=?, term_months=? WHERE id=?", after.start, after.maturity, after.rate, after.term_months, d.id);
  } else {
    run(ctx, "UPDATE deposits SET auto_renew=?, renewal_term_months=?, renewal_rate=? WHERE id=?",
      after.auto_renew ? 1 : 0, after.renewal_term_months ?? null, after.renewal_rate ?? null, d.id);
  }
  const msg = plan.mode === "toggle"
    ? (after.auto_renew ? "已設定到期自動轉期。" : "已取消自動轉期，到期本息轉入活存。")
    : plan.mode === "renew_now"
      ? `已續存 ${String(after.term_months)} 個月，牌告利率 ${String(after.rate)}%（示範），新到期日 ${String(after.maturity)}。`
      : `將於到期日 ${String(d.maturity)} 以 ${String(after.renewal_term_months)} 個月、牌告利率 ${String(after.renewal_rate)}%（示範）自動轉期。`;
  return { deposit_id: d.id, mode: plan.mode, before: plan.before, after, message: msg };
}

// ---------------------------------------------------------------- debit card

function reportLostDebitCard(ctx: Ctx, s: Session, a: A): Row {
  const e = needVerified(s);
  if (e) return e;
  const r = one(ctx, "SELECT * FROM cards WHERE no=? AND customer_id=?", text(a.card_no), s.customer_id);
  if (!r) return { error: "CARD_NOT_FOUND" };
  if (r.card_type !== "debit") return { error: "WRONG_CARD_TYPE", message: "這是信用卡：請改用 freeze_card。" };
  run(ctx, "UPDATE cards SET status='reported_lost' WHERE no=?", r.no);
  return { card: r.no, card_type: "金融卡", status: "reported_lost", status_zh: "掛失停用", reason: text(a.reason),
    linked_account: maskAcct(String(r.linked_account)),
    notes: ["掛失後即停止提款與消費功能（示範說明）。", "補發需臨櫃或依本行規定辦理。", `掛失手續費 NT$${DEBIT_LOSS_FEE}（示範金額）。`] };
}

export const TOOLS: Record<string, Tool> = {
  transfer_funds: { fn: transferFunds, required: ["to_bank_code", "to_account", "amount"], optional: ["memo"] },
  get_card_statement: { fn: getCardStatement, required: [], optional: ["card_no"] },
  pay_card_bill: { fn: payCardBill, required: ["amount"], optional: ["card_no"] },
  terminate_deposit: { fn: terminateDeposit, required: ["deposit_id"], optional: [] },
  renew_deposit: { fn: renewDeposit, required: ["deposit_id"], optional: ["term_months"] },
  report_lost_debit_card: { fn: reportLostDebitCard, required: ["card_no", "reason"], optional: [] },
};

registerExecutor("transfer_funds", executeTransfer);
registerExecutor("terminate_deposit", executeTermination);
registerExecutor("pay_card_bill", executeCardBill);

export function snapshot(ctx: Ctx): Row {
  return {
    statements: all(ctx, "SELECT * FROM statements ORDER BY id").map((st) => ({
      ...st, items: all(ctx, "SELECT posted, merchant, amount FROM statement_items WHERE statement_id=? ORDER BY posted", st.id) })),
    deposits: all(ctx, "SELECT * FROM deposits ORDER BY id").map((d) => ({ ...d, auto_renew: Boolean(d.auto_renew) })),
    transfers: all(ctx, "SELECT * FROM transfers ORDER BY id DESC"),
  };
}
void digits;
