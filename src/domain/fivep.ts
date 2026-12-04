// 5P credit readiness (People, Purpose, Payment, Protection, Perspective) for the SME interview in /pulse.
// Deterministic: seeded consented data + the customer's own answers in, readiness 0–100 per P out.
// Readiness means "how much of what an officer needs is on file", NOT a score and never an approval probability.
// Unknown stays unknown: nothing is guessed. 聯徵 / personal credit is never asked or read here; it is listed as
// 「由行員於授權後查詢」 and excluded from the readiness denominator.
import type { Db, Row } from "./util.ts";

export const PS = ["people", "purpose", "payment", "protection", "perspective"] as const;
export type P = (typeof PS)[number];
export const P_LABEL: Record<P, { zh: string; en: string }> = {
  people: { zh: "借款戶", en: "People" },
  purpose: { zh: "資金用途", en: "Purpose" },
  payment: { zh: "還款來源", en: "Payment" },
  protection: { zh: "債權保障", en: "Protection" },
  perspective: { zh: "未來展望", en: "Perspective" },
};
export const JCIC_STAFF_NOTE = "由行員於授權後查詢";
export const JCIC_STAFF_NOTE_EN = "Checked by bank staff after your authorisation";

type Opt = { value: string; zh: string; en: string };
type Ask = { type: "number"; unit_zh: string; unit_en: string; min: number; max: number } | { type: "choice"; options: Opt[] };
type Seed = (f: Facts) => { zh: string; en: string } | null;
type ItemDef = {
  key: string; p: P; weight: number; zh: string; en: string;
  /** Asked of the customer (one at a time) when missing. */
  ask?: Ask; q_zh?: string; q_en?: string;
  /** Known from the seeded, consented data. */
  seed?: Seed;
  /** A document type (src/domain/docs.ts) the customer may attach instead of answering. */
  doc?: string;
  /** Staff-only: never asked, never scored. */
  staff?: boolean;
};

export type Facts = {
  company: string | null; tax_id: string | null; founded: string | null; employees: number | null; capital: number | null;
  industry_code: string | null; debt_service_monthly: number | null;
  revenue_12m: number | null; revenue_first: number | null; revenue_last: number | null;
  ar_open: number | null; top_buyer_share: number | null;
};

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const yes = { value: "yes", zh: "是", en: "Yes" }, no = { value: "no", zh: "否", en: "No" };

export const ITEMS: ItemDef[] = [
  // People
  { key: "registration", p: "people", weight: 20, zh: "公司登記", en: "Company registration", doc: "company_registration",
    seed: (f) => (f.tax_id ? { zh: `統編 ${f.tax_id}`, en: `Tax ID ${f.tax_id}` } : null) },
  { key: "years_in_business", p: "people", weight: 15, zh: "設立年數", en: "Years in business", doc: "company_registration",
    seed: (f) => (f.founded ? { zh: `${f.founded} 設立`, en: `Founded ${f.founded}` } : null) },
  { key: "employees", p: "people", weight: 10, zh: "員工人數", en: "Employees",
    seed: (f) => (f.employees != null ? { zh: `${f.employees} 人`, en: `${f.employees}` } : null) },
  { key: "owner_years", p: "people", weight: 15, zh: "負責人從業年資", en: "Owner's years in the trade",
    q_zh: "負責人在這個行業幾年了？", q_en: "How many years has the owner worked in this trade?",
    ask: { type: "number", unit_zh: "年", unit_en: "years", min: 0, max: 80 } },
  { key: "jcic", p: "people", weight: 0, zh: "聯徵信用紀錄", en: "Credit bureau (JCIC)", staff: true },
  // Purpose
  { key: "loan_amount", p: "purpose", weight: 30, zh: "申貸金額", en: "Amount",
    q_zh: "需要借多少？", q_en: "How much do you need?",
    ask: { type: "number", unit_zh: "元", unit_en: "NT$", min: 10_000, max: 1_000_000_000 } },
  { key: "loan_use", p: "purpose", weight: 25, zh: "資金用途", en: "Use of funds",
    q_zh: "這筆錢要用在哪裡？", q_en: "What is the money for?",
    ask: { type: "choice", options: [
      { value: "working_capital", zh: "週轉金", en: "Working capital" },
      { value: "import_payment", zh: "進口貨款", en: "Import payment" },
      { value: "inventory", zh: "購料備貨", en: "Inventory" },
      { value: "equipment", zh: "機器設備", en: "Equipment" },
    ] } },
  { key: "loan_term", p: "purpose", weight: 25, zh: "借款期間", en: "Term",
    q_zh: "預計多久還完？", q_en: "Over how long will you repay?",
    ask: { type: "choice", options: [
      { value: "12", zh: "1 年", en: "1 year" }, { value: "24", zh: "2 年", en: "2 years" },
      { value: "36", zh: "3 年", en: "3 years" }, { value: "60", zh: "5 年", en: "5 years" },
    ] } },
  // Payment
  { key: "revenue_12m", p: "payment", weight: 25, zh: "近 12 個月營收", en: "Revenue, last 12 months", doc: "vat_401",
    seed: (f) => (f.revenue_12m ? { zh: `NT$${fmt(f.revenue_12m)}（401）`, en: `NT$${fmt(f.revenue_12m)} (401)` } : null) },
  { key: "repayment_source", p: "payment", weight: 25, zh: "主要還款來源", en: "Main repayment source",
    q_zh: "主要用什麼錢來還款？", q_en: "What will mainly repay the loan?",
    ask: { type: "choice", options: [
      { value: "sales", zh: "營業收入", en: "Sales" },
      { value: "receivables", zh: "應收帳款回收", en: "Collected receivables" },
      { value: "other", zh: "其他收入", en: "Other income" },
    ] } },
  { key: "receivables", p: "payment", weight: 15, zh: "應收帳款", en: "Receivables", doc: "invoice",
    seed: (f) => (f.ar_open != null ? { zh: `未收 NT$${fmt(f.ar_open)}`, en: `NT$${fmt(f.ar_open)} open` } : null) },
  { key: "existing_debt", p: "payment", weight: 10, zh: "現有借款月付", en: "Existing monthly debt payments", doc: "bank_statement",
    seed: (f) => (f.debt_service_monthly != null ? { zh: `月付 NT$${fmt(f.debt_service_monthly)}（他行資料）`, en: `NT$${fmt(f.debt_service_monthly)}/month (other-bank data)` } : null) },
  // Protection
  { key: "guarantee", p: "protection", weight: 20, zh: "信保資格", en: "SMEG guarantee eligibility",
    seed: (f) => ((f.employees != null && f.employees < 200) || (f.capital != null && f.capital <= 100_000_000)
      ? { zh: "中小企業，初判可申請信保（由信保基金核定）", en: "SME: likely eligible (the guarantee fund decides)" } : null),
    q_zh: "公司是中小企業嗎？（資本額 1 億以下或員工 200 人以下）", q_en: "Is the company an SME? (capital ≤ NT$100M or < 200 staff)",
    ask: { type: "choice", options: [yes, no] } },
  { key: "collateral", p: "protection", weight: 20, zh: "擔保品", en: "Collateral",
    q_zh: "有可以提供的擔保品嗎？", q_en: "Can you offer any collateral?",
    ask: { type: "choice", options: [
      { value: "none", zh: "沒有", en: "None" }, { value: "property", zh: "不動產", en: "Property" },
      { value: "deposit", zh: "定存單", en: "Time deposit" }, { value: "equipment", zh: "機器設備", en: "Equipment" },
    ] } },
  { key: "guarantor", p: "protection", weight: 10, zh: "保證人", en: "Guarantor",
    q_zh: "負責人願意擔任保證人嗎？", q_en: "Will the owner act as guarantor?",
    ask: { type: "choice", options: [yes, no] } },
  // Perspective
  { key: "industry", p: "perspective", weight: 15, zh: "行業", en: "Industry",
    seed: (f) => (f.industry_code ? { zh: `營業項目 ${f.industry_code}`, en: `Business code ${f.industry_code}` } : null) },
  { key: "revenue_trend", p: "perspective", weight: 15, zh: "營收趨勢", en: "Revenue trend", doc: "vat_401",
    seed: (f) => {
      if (!f.revenue_first || !f.revenue_last) return null;
      const g = (f.revenue_last - f.revenue_first) / f.revenue_first;
      const s = `${g >= 0 ? "+" : ""}${(g * 100).toFixed(1)}%`;
      return { zh: `${s}（401 首末期）`, en: `${s} (first vs last 401 period)` };
    } },
  { key: "customer_concentration", p: "perspective", weight: 10, zh: "客戶集中度", en: "Customer concentration",
    seed: (f) => (f.top_buyer_share != null ? { zh: `最大客戶 ${(f.top_buyer_share * 100).toFixed(0)}%`, en: `Top buyer ${(f.top_buyer_share * 100).toFixed(0)}%` } : null) },
  { key: "outlook", p: "perspective", weight: 15, zh: "明年訂單", en: "Next year's orders",
    q_zh: "明年的訂單看起來如何？", q_en: "How do next year's orders look?",
    ask: { type: "choice", options: [
      { value: "growing", zh: "成長", en: "Growing" }, { value: "flat", zh: "持平", en: "Flat" }, { value: "declining", zh: "下滑", en: "Declining" },
    ] } },
];
const BY_KEY = new Map(ITEMS.map((i) => [i.key, i]));

/** Read what the bank already holds for this customer. Every query is optional: a missing table means unknown. */
export function gatherFacts(db: Db, cid: string | null): Facts {
  const q = (sql: string, ...p: unknown[]): Row[] => {
    try {
      return db.all(sql, ...p);
    } catch {
      return [];
    }
  };
  const num = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const prof = cid ? q("SELECT * FROM company_profiles WHERE customer_id = ?", cid)[0] ?? {} : {};
  const s401 = cid ? q("SELECT sales FROM sme_401 WHERE customer_id = ? ORDER BY period", cid) : [];
  const ar = cid ? q("SELECT SUM(amount) AS s, COUNT(*) AS n FROM invoices WHERE customer_id = ? AND kind = 'ar' AND status = 'open'", cid)[0] : null;
  const ei = cid ? q("SELECT top_buyer_share FROM einvoice_summary WHERE customer_id = ?", cid)[0] : null;
  return {
    company: (prof.company as string) ?? null,
    tax_id: (prof.tax_id as string) || null,
    founded: (prof.founded as string) || null,
    employees: num(prof.employees),
    capital: num(prof.capital),
    industry_code: (prof.industry_code as string) || null,
    debt_service_monthly: num(prof.debt_service_monthly),
    revenue_12m: s401.length ? s401.reduce((a, r) => a + Number(r.sales ?? 0), 0) : null,
    revenue_first: s401.length >= 2 ? num(s401[0].sales) : null,
    revenue_last: s401.length >= 2 ? num(s401[s401.length - 1].sales) : null,
    ar_open: ar && Number(ar.n) > 0 ? num(ar.s) : null,
    top_buyer_share: num(ei?.top_buyer_share),
  };
}

export type Answer = { value: string; source: "answer" | "doc"; doc_id?: number | null };
export type Answers = Record<string, Answer>;

/** Validate one answer. Returns the normalised value, or {error}. A doc answer needs only a known doc-capable key. */
export function validateAnswer(key: unknown, value: unknown, docId: unknown = null): { key: string; answer: Answer } | { error: string } {
  const it = BY_KEY.get(String(key ?? ""));
  if (!it || it.staff) return { error: "unknown key" };
  if (docId != null && docId !== "") {
    const id = Number(docId);
    if (!Number.isInteger(id) || id <= 0) return { error: "bad doc_id" };
    return { key: it.key, answer: { value: String(value ?? "").slice(0, 200) || `doc:${id}`, source: "doc", doc_id: id } };
  }
  if (!it.ask) return { error: "this item comes from your records or a document" };
  const raw = String(value ?? "").trim();
  if (it.ask.type === "number") {
    const n = Number(raw.replace(/[,\s]/g, ""));
    if (!raw || !Number.isFinite(n) || n < it.ask.min || n > it.ask.max) return { error: `number between ${it.ask.min} and ${it.ask.max}` };
    return { key: it.key, answer: { value: String(n), source: "answer" } };
  }
  if (!it.ask.options.some((o) => o.value === raw)) return { error: `one of ${it.ask.options.map((o) => o.value).join(", ")}` };
  return { key: it.key, answer: { value: raw, source: "answer" } };
}

const display = (it: ItemDef, a: Answer): { zh: string; en: string } => {
  if (a.source === "doc") return { zh: "已附文件", en: "Document attached" };
  if (it.ask?.type === "number") {
    const n = fmt(Number(a.value));
    return it.ask.unit_zh === "元" ? { zh: `NT$${n}`, en: `NT$${n}` } : { zh: `${n} ${it.ask.unit_zh}`, en: `${n} ${it.ask.unit_en}` };
  }
  const o = it.ask?.type === "choice" ? it.ask.options.find((x) => x.value === a.value) : null;
  return o ? { zh: o.zh, en: o.en } : { zh: a.value, en: a.value };
};

/** Readiness per P, the missing items, and the ONE next question (highest weight first; ties keep P order). */
export function readiness(facts: Facts, answers: Answers): Row {
  const items = ITEMS.map((it, order) => {
    if (it.staff) {
      return { key: it.key, p: it.p, label_zh: it.zh, label_en: it.en, status: "staff", weight: 0, order,
        value_zh: JCIC_STAFF_NOTE, value_en: JCIC_STAFF_NOTE_EN };
    }
    const a = answers[it.key];
    const s = a ? null : it.seed?.(facts) ?? null;
    const v = a ? display(it, a) : s;
    return {
      key: it.key, p: it.p, label_zh: it.zh, label_en: it.en, weight: it.weight, order,
      status: v ? "known" : "missing",
      source: a ? a.source : s ? "records" : null,
      value_zh: v?.zh ?? null, value_en: v?.en ?? null,
      ...(a?.doc_id ? { doc_id: a.doc_id } : {}),
      askable: !!it.ask, doc: it.doc ?? null,
    };
  });
  const ps = PS.map((p) => {
    const mine = items.filter((i) => i.p === p && i.status !== "staff");
    const total = mine.reduce((s, i) => s + i.weight, 0);
    const got = mine.filter((i) => i.status === "known").reduce((s, i) => s + i.weight, 0);
    return {
      p, label_zh: P_LABEL[p].zh, label_en: P_LABEL[p].en,
      readiness: total ? Math.round((100 * got) / total) : 0,
      missing: mine.filter((i) => i.status === "missing").map((i) => ({ key: i.key, label_zh: i.label_zh, label_en: i.label_en })),
    };
  });
  const pIdx = (p: P) => PS.indexOf(p);
  const queue = items
    .filter((i) => i.status === "missing" && (("askable" in i && i.askable) || ("doc" in i && i.doc)))
    .sort((a, b) => b.weight - a.weight || pIdx(a.p) - pIdx(b.p) || a.order - b.order);
  const questions = queue.map((q) => {
    const n = BY_KEY.get(q.key)!;
    return {
      key: n.key, p: n.p, label_zh: n.zh, label_en: n.en,
      question_zh: n.q_zh ?? `請附上「${n.zh}」相關文件`, question_en: n.q_en ?? `Please attach a document for "${n.en}"`,
      input: n.ask ?? null, doc: n.doc ?? null, weight: n.weight,
    };
  });
  const next = questions[0] ?? null;
  return {
    ps, items, next, queue: questions,
    remaining: queue.length,
    staff_only: [{ key: "jcic", label_zh: "聯徵信用紀錄", label_en: "Credit bureau (JCIC)", note_zh: JCIC_STAFF_NOTE, note_en: JCIC_STAFF_NOTE_EN }],
    note_zh: "準備度＝行員審件所需資料是否齊全，不是評分，也不代表核貸機率。",
    note_en: "Readiness means how much of what an officer needs is on file. It is not a score and not an approval probability.",
  };
}
