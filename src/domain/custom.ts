// Test customers people build themselves (/new): pick 個人 or 企業, answer a few taps, and the demo bank gets a customer
// whose numbers follow the answers. Everything is fictional test data in this visitor's own demo bank.
//
// A company starts as a copy of 旭日 (createCustomerOnTheFly, so every step of the SME journey works) and is then
// rewritten: industry → name, registry items and FX supplier; revenue → the scale of every amount; overdue
// receivables → which invoices are past due; foreign currency → zero, one or two FX bills; the biggest problem → the
// size of the 60-day cash gap (the starting cash is solved so the check-up shows it). The grade, the loan size and
// the bank's advice then come out of the existing rules, not out of this file.
// A person starts as a copy of 林美玲 (C001) with the age, income and main need applied.
import type { Ctx, Row } from "./util.ts";
import { addDays, all, one, pyDumps, run, sixDigits, today } from "./util.ts";
import { HORIZON_DAYS, createCustomerOnTheFly } from "./journey.ts";
import { type Answers as BizAnswers, parseAnswers as parseBiz } from "./checkup.ts";

export const PERSON_Q = {
  age: ["a20", "a30", "a40", "a50", "a65"],
  income: ["lt40", "m40_80", "m80_150", "gt150"], // monthly, NT$ thousands
  need: ["save", "card", "pay", "invest", "dispute"],
} as const;
type PQ = typeof PERSON_Q;
export type PersonAnswers = { [K in keyof PQ]: PQ[K][number] };
export type { BizAnswers };

export function parsePerson(v: unknown): PersonAnswers | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, allowed] of Object.entries(PERSON_Q)) {
    const x = o[k];
    if (typeof x !== "string" || !(allowed as readonly string[]).includes(x)) return null;
    out[k] = x;
  }
  return out as PersonAnswers;
}
export { parseBiz };

export type Created = { id: string; kind: "business" | "personal"; name: string; company: string | null; phone: string; birthday: string; tax_id: string | null };

/** At most this many self-built customers per demo bank (each copies a few dozen rows). */
export const MAX_CUSTOM = 30;
export const customCount = (ctx: Ctx) => Number((one(ctx, "SELECT count(*) AS n FROM customers WHERE id LIKE 'N%'") as Row).n);

const rand = (n: number) => Math.floor(Math.random() * n);
const pick = <T>(xs: readonly T[]) => xs[rand(xs.length)];
const phone = () => `09${String(10_000_000 + rand(89_999_999)).slice(0, 8)}`;

// ---------------------------------------------------------------- companies

type Ind = { code: string; items: string[]; names: string[]; cur: "JPY" | "USD"; supplier: string; country: string; goods: string; bank: string; swift: string };
/** Fictional names only. Counterparties are generic (客戶甲…) except food, which keeps 旭日's fictional buyers. */
export const IND: Record<BizAnswers["ind"], Ind> = {
  mfg: { code: "CB01010", items: ["CB01010 機械設備製造業"], names: ["精鋒機械", "鉅成精密", "永昕工業", "晟豐機械"], cur: "JPY",
    supplier: "Demo Machine Tools 株式会社", country: "日本 JP", goods: "CNC 刀具與零件", bank: "Demo Bank of Nagoya（示範）", swift: "DEMOJPNG" },
  trade: { code: "F401010", items: ["F401010 國際貿易業"], names: ["環宇國際貿易", "大洋國際", "嘉禾貿易", "遠揚實業"], cur: "USD",
    supplier: "Demo Trading Inc.", country: "美國 US", goods: "進口商品（整櫃）", bank: "Demo Bank of California（示範）", swift: "DEMOUS6L" },
  food: { code: "F102170", items: ["F102170 食品什貨批發業", "F401010 國際貿易業"], names: ["晨光食品", "青禾食品", "海川食品", "新禾食品"], cur: "JPY",
    supplier: "山田水産株式会社", country: "日本 JP", goods: "冷凍干貝（北海道產）", bank: "Demo Bank of Hokkaido（示範）", swift: "DEMOJPJT" },
  tech: { code: "I301010", items: ["I301010 資訊軟體服務業"], names: ["雲脈科技", "智匯資訊", "光譜數位", "曜石科技"], cur: "USD",
    supplier: "Demo Cloud Systems LLC", country: "美國 US", goods: "伺服器與雲端授權", bank: "Demo Bank of Seattle（示範）", swift: "DEMOUS7S" },
  other: { code: "JZ99990", items: ["JZ99990 未分類其他服務業"], names: ["安和企業", "百川服務", "永樂企業", "德馨企業"], cur: "JPY",
    supplier: "Demo Supply 株式会社", country: "日本 JP", goods: "營業用設備", bank: "Demo Bank of Osaka（示範）", swift: "DEMOJPOS" },
};
const BUYERS_FOOD = ["美味餐飲集團股份有限公司", "港都海產行", "好鮮連鎖超市股份有限公司", "海味日式料理有限公司"];
const BUYERS = ["客戶甲股份有限公司", "客戶乙企業社", "客戶丙股份有限公司", "客戶丁有限公司"];
const SUPPLIERS_FOOD = ["宏昌包材企業社", "北極星冷鏈物流有限公司"];
const SUPPLIERS = ["供應商甲企業社", "供應商乙有限公司"];

/** Yearly revenue per band; 旭日 (the template) is NT$24M a year. */
export const REVENUE: Record<BizAnswers["rev"], number> = { lt10: 6_000_000, m10_50: 24_000_000, m50_200: 96_000_000, gt200: 300_000_000 };
/** Due dates (days from today) of the four receivables: a negative day is overdue. Shares: 0%, 13%, 48%, 35% of NT$1.085M. */
const AR_DUE: Record<BizAnswers["ar"], number[]> = { lt10: [8, 18, 15, 40], p10_30: [8, -12, 15, 40], gt30: [-25, -12, 15, 40], unknown: [-25, 18, 15, 40] };
const AR_BASE = [380_000, 145_000, 260_000, 300_000];
const AP_BASE: [number, number, number][] = [[0, 180_000, 12], [1, 95_000, 20], [0, 150_000, 45]];
/** The 60-day cash gap the check-up should show, as a share of monthly revenue. null = no gap, half a month spare: for
 *  "customers pay late" the problem shows as overdue receivables (the bank list says 建議催收), not as a loan. */
export const GAP_TARGET: Record<BizAnswers["prob"], number | null> = { cash: 0.25, late: null, fx: 0.12, cost: 0.1, none: null };
const SALES_BASE = [3_700_000, 3_800_000, 3_900_000, 4_000_000, 4_200_000, 4_400_000]; // 旭日's six 401 periods
/** Per problem: monthly payroll for a NT$24M firm, the purchases share of sales per 401 period, and the sales pattern.
 *  Cash trouble = 旭日's thin margin and lumpy sales; rising costs = purchases climbing from 69% to 77%; no problem = wider
 *  margin. Every test company still earns enough to service a loan, so the journey's loan step always has an amount. */
const PROFILE: Record<BizAnswers["prob"], { payroll: number; ratio: (i: number) => number; sales: number[] }> = {
  cash: { payroll: 420_000, ratio: () => 0.7, sales: [3_300_000, 4_500_000, 3_500_000, 4_700_000, 3_600_000, 4_400_000] },
  late: { payroll: 380_000, ratio: () => 0.7, sales: SALES_BASE },
  fx: { payroll: 380_000, ratio: () => 0.7, sales: SALES_BASE },
  cost: { payroll: 360_000, ratio: (i) => 0.69 + i * 0.016, sales: SALES_BASE },
  none: { payroll: 360_000, ratio: () => 0.66, sales: SALES_BASE },
};

const round = (x: number, step: number) => Math.max(step, Math.round(x / step) * step);

export function createCustomBusiness(ctx: Ctx, a: BizAnswers): Created {
  const T = today(ctx);
  const ind = IND[a.ind];
  const s = REVENUE[a.rev] / 24_000_000;
  const tel = phone();
  const birthday = `${1965 + rand(26)}-${String(1 + rand(12)).padStart(2, "0")}-${String(1 + rand(28)).padStart(2, "0")}`;
  const tax = `95${sixDigits()}`;
  const id = createCustomerOnTheFly(ctx, "business", tel, birthday, tax);
  const rep = String((one(ctx, "SELECT representative FROM company_profiles WHERE customer_id=?", id) as Row).representative);
  const company = `${pick(ind.names)}${a.ind === "other" ? "有限公司" : "股份有限公司"}`;
  const food = a.ind === "food";
  const buyers = food ? BUYERS_FOOD : BUYERS, sups = food ? SUPPLIERS_FOOD : SUPPLIERS;

  // Receivables and payables, rebuilt from the answers.
  run(ctx, "DELETE FROM invoices WHERE customer_id=?", id);
  const events: { day: number; amount: number }[] = [];
  AR_BASE.forEach((amt, i) => {
    const due = AR_DUE[a.ar][i], amount = round(amt * s, 1000);
    run(ctx, "INSERT INTO invoices (customer_id, kind, counterparty, amount, issued, due, status) VALUES (?,?,?,?,?,?,?)",
      id, "ar", buyers[i], amount, addDays(T, due - 30), addDays(T, due), "open");
    if (due >= 0 && due <= HORIZON_DAYS) events.push({ day: due, amount });
  });
  const apMul = a.prob === "cost" ? 1.25 : 1;
  for (const [who, amt, due] of AP_BASE) {
    const amount = round(amt * s * apMul, 1000);
    run(ctx, "INSERT INTO invoices (customer_id, kind, counterparty, amount, issued, due, status) VALUES (?,?,?,?,?,?,?)",
      id, "ap", sups[who], amount, addDays(T, due - 30), addDays(T, due), "open");
    events.push({ day: due, amount: -amount });
  }

  // Foreign-currency supplier bills: none, one, or two.
  run(ctx, "DELETE FROM fx_invoices WHERE customer_id=?", id);
  const rate = Number((one(ctx, "SELECT spot_sell FROM fx WHERE currency=?", ind.cur) as Row | null)?.spot_sell ?? (ind.cur === "JPY" ? 0.2121 : 31.97));
  const fxBills = a.fx === "no" ? [] : a.fx === "some" ? [{ twd: 630_000, due: 28, shipped: -17 }] : [{ twd: 630_000, due: 28, shipped: -17 }, { twd: 380_000, due: 50, shipped: -5 }];
  fxBills.forEach((b, i) => {
    const twd = b.twd * s * (a.prob === "fx" ? 1.6 : 1);
    const amount = round(twd / rate, ind.cur === "JPY" ? 10_000 : 100);
    run(ctx, `INSERT INTO fx_invoices (customer_id, invoice_no, supplier, country, currency, amount, goods, terms, shipped, due,
      beneficiary_bank, swift, beneficiary_account, customs, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, `TD-${T.slice(0, 4)}-${sixDigits().slice(0, 4)}${i}`, ind.supplier, ind.country, ind.cur, amount, ind.goods,
      "T/T 提單日後 45 天（貨到後付款）", addDays(T, b.shipped), addDays(T, b.due), ind.bank, ind.swift, `00${sixDigits()}${i}`,
      "進口報關：本公司自行報關（進口報單 示範）", "open");
    events.push({ day: b.due, amount: -Math.round(amount * rate) });
  });

  // Payroll and rent (the recurring outflows the check-up reads), at NT$30k a head.
  const prof = PROFILE[a.prob];
  const employees = Math.max(3, Math.round((prof.payroll / 30_000) * s));
  const recurring = [
    { label: `薪資（${employees} 人）`, amount: round(prof.payroll * s, 1000), days: [1, 31] },
    { label: a.ind === "mfg" ? "廠房租金" : a.ind === "tech" ? "辦公室租金" : "倉庫租金", amount: round(120_000 * s, 1000), days: [27, 57] },
  ];
  for (const r of recurring) for (const d of r.days) if (d <= HORIZON_DAYS) events.push({ day: d, amount: -r.amount });

  // Starting cash: solved so the check-up's lowest point gives the gap the answer implies.
  // Same ordering as computeCheckup: by day, inflows first on the same day.
  const lowest = () => {
    let bal = 0, low = Infinity;
    for (const e of [...events].sort((x, y) => x.day - y.day || y.amount - x.amount)) { bal += e.amount; low = Math.min(low, bal); }
    return low === Infinity ? 0 : low;
  };
  const monthly = REVENUE[a.rev] / 12;
  const target = GAP_TARGET[a.prob];
  const floor = round(monthly * 0.05, 1000);
  let low = lowest();
  if (target !== null && -low - monthly * target < floor) {
    // The inflows alone would cover the bills: the bi-monthly VAT payment (營業稅) brings the gap to what the answer said.
    const vat = round(floor + monthly * target + low, 1000);
    run(ctx, "INSERT INTO invoices (customer_id, kind, counterparty, amount, issued, due, status) VALUES (?,?,?,?,?,?,?)",
      id, "ap", "營業稅（401 申報）", vat, addDays(T, -10), addDays(T, 5), "open");
    events.push({ day: 5, amount: -vat });
    low = lowest();
  }
  const start = round(Math.max(floor, target === null ? -low + monthly * 0.5 : -low - monthly * target), 1000);
  run(ctx, "UPDATE accounts SET balance=? WHERE customer_id=?", start, id);
  for (const ac of all(ctx, "SELECT no FROM accounts WHERE customer_id=?", id)) {
    run(ctx, "UPDATE txns SET amount=ROUND(amount * ?) WHERE account_no=?", s, ac.no);
    if (a.prob === "none") run(ctx, "UPDATE txns SET amount=ROUND(amount * 0.93) WHERE account_no=? AND amount < 0", ac.no);
    if (a.prob === "cost") run(ctx, "UPDATE txns SET amount=ROUND(amount * 1.02) WHERE account_no=? AND amount < 0", ac.no);
  }

  // 401 VAT returns and the e-invoice summary: revenue band, and margins squeezed when costs are the problem.
  run(ctx, "DELETE FROM sme_401 WHERE customer_id=?", id);
  const periods = all(ctx, "SELECT period FROM sme_401 WHERE customer_id='C007' ORDER BY period").map((r) => String(r.period));
  let salesSum = 0, purchSum = 0;
  periods.forEach((p, i) => {
    const sales = round((prof.sales[i] ?? prof.sales[prof.sales.length - 1]) * s, 1000);
    const ratio = prof.ratio(i);
    const purch = Math.round(sales * ratio);
    salesSum += sales; purchSum += purch;
    run(ctx, "INSERT INTO sme_401 VALUES (?,?,?,?,?,?)", id, p, sales, Math.round(sales * 0.05), purch, Math.round(purch * 0.05));
  });
  run(ctx, "UPDATE einvoice_summary SET sales_total=?, cogs_total=?, top_buyer=? WHERE customer_id=?", salesSum, purchSum, buyers[2], id);
  run(ctx, "UPDATE credit_bureau SET debt_balance=? WHERE customer_id=?", round(300_000 * s, 1000), id);

  // Company registry row and the customer's display name.
  const founded = `${2008 + rand(13)}-${String(1 + rand(12)).padStart(2, "0")}-${String(1 + rand(28)).padStart(2, "0")}`;
  run(ctx, `UPDATE company_profiles SET company=?, founded=?, capital=?, business_items=?, employees=?, recurring=?, industry_code=?,
    opex_other_monthly=?, debt_service_monthly=?, registry=? WHERE customer_id=?`,
    company, founded, round(5_000_000 * Math.max(0.4, s), 100_000), pyDumps(ind.items), employees, pyDumps(recurring), ind.code,
    round(20_000 * s, 1000), round(12_000 * s, 1000), "商工登記公示資料（自建測試資料）", id);
  run(ctx, "UPDATE customers SET name=?, tags=? WHERE id=?", `${company}（負責人 ${rep}）`, "潛在客戶,新客戶,自建測試資料", id);
  return { id, kind: "business", name: rep, company, phone: tel, birthday, tax_id: tax };
}

// ---------------------------------------------------------------- people

/** Balance scale against 林美玲 (NT$1.28M savings), per monthly income band. */
const INCOME_SCALE: Record<PersonAnswers["income"], number> = { lt40: 0.15, m40_80: 0.35, m80_150: 0.8, gt150: 2 };
const AGE_YEARS: Record<PersonAnswers["age"], number> = { a20: 25, a30: 35, a40: 45, a50: 57, a65: 68 };
const NEED_TAG: Record<PersonAnswers["need"], string> = { save: "想多存錢", card: "信用卡帳單", pay: "轉帳付款", invest: "想開始投資", dispute: "疑似重複扣款" };

export function createCustomPerson(ctx: Ctx, a: PersonAnswers): Created {
  const T = today(ctx);
  const y = Number(T.slice(0, 4)) - AGE_YEARS[a.age];
  const birthday = `${y}-${String(1 + rand(12)).padStart(2, "0")}-${String(1 + rand(28)).padStart(2, "0")}`;
  const tel = phone();
  const id = createCustomerOnTheFly(ctx, "personal", tel, birthday, null);
  const k = INCOME_SCALE[a.income];
  const name = String((one(ctx, "SELECT name FROM customers WHERE id=?", id) as Row).name);
  run(ctx, "UPDATE accounts SET balance=ROUND(balance * ?, 2) WHERE customer_id=?", k, id);
  run(ctx, "UPDATE deposits SET principal=ROUND(principal * ? / 10000) * 10000 WHERE customer_id=?", k, id);
  run(ctx, "UPDATE cards SET credit_limit=MAX(30000, ROUND(credit_limit * ? / 10000) * 10000) WHERE customer_id=?", Math.max(0.3, k), id);
  // The family payee carries the new customer's surname (林媽媽 → 陳媽媽).
  run(ctx, "UPDATE payees SET name=? WHERE customer_id=? AND name='林媽媽'", `${name.slice(0, 1)}媽媽`, id);
  const seg = a.age === "a65" ? "Senior" : k >= 0.8 ? "Wealth" : a.age === "a20" ? "Youth" : "Mass";
  run(ctx, "UPDATE customers SET segment=?, tags=? WHERE id=?", seg, `新客戶,自建測試資料,${NEED_TAG[a.need]}`, id);
  return { id, kind: "personal", name, company: null, phone: tel, birthday, tax_id: null };
}

export function createCustom(ctx: Ctx, kind: "business" | "personal", raw: unknown): Created | { error: string } {
  if (customCount(ctx) >= MAX_CUSTOM) return { error: "TOO_MANY" };
  if (kind === "business") { const a = parseBiz(raw); return a ? createCustomBusiness(ctx, a) : { error: "BAD_ANSWERS" }; }
  const a = parsePerson(raw);
  return a ? createCustomPerson(ctx, a) : { error: "BAD_ANSWERS" };
}
