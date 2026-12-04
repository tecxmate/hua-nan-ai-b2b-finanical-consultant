// Credit view: a transparent, deterministic scorecard computed from the consented data (plus seeded 聯徵, staff only).
// The agent mediates: the SME sees the FACTORS and how to improve them; the grade, limit and rate band are bank-side
// only (console and staff routes). The officer decides; nothing here approves anything. Values marked 示範 are seeded.
// No protected or irrelevant attributes (age, gender, nationality, owner identity) are inputs.
import type { Ctx, Row } from "./util.ts";
import { all, fmt0, one, run } from "./util.ts";
import type { Session, Tool } from "./bank.ts";
import { needVerified } from "./bank.ts";
import { computeCheckup, healthReport, INSTANT_GUARANTEE_CAP, LOAN_RATE, LOAN_TERM_MONTHS, annuityPayment, dscr } from "./journey.ts";
import { externalFactors } from "./external.ts";
import { consentValid } from "./consent.ts";

/** 聯徵 firewall (JCIC forbids marketing use): bureau data is read only for credit review, after a loan application with a
 *  separate credit-inquiry consent (granted at the loan e-sign). The opportunity side (check-up, forecast, plan, SME factors)
 *  never reads it. */
export const JCIC_SOURCE = "jcic";
export const JCIC_LINE = "聯徵資料僅用於授信審查，不回流行銷";
export const jcicAuthorised = (ctx: Ctx, cid: string | null) => consentValid(ctx, cid, JCIC_SOURCE, "credit_report");
/** Months of repayments used to estimate existing borrowing from 他行 Open Banking data (no JCIC). 示範. */
const OB_DEBT_MONTHS = 24;

export const SCHEMA: string[] = [
  "DROP TABLE IF EXISTS credit_bureau",
  // 聯徵 JCIC summary (seeded, 示範). Read only for the bank view; never in a tool result the customer or MCP sees.
  `CREATE TABLE credit_bureau (customer_id TEXT PRIMARY KEY, debt_balance REAL, late_12m INTEGER, bounced INTEGER,
    inquiries_3m INTEGER, note TEXT)`,
];

export function seed(ctx: Ctx): void {
  run(ctx, "INSERT INTO credit_bureau VALUES (?,?,?,?,?,?)", "C007", 300_000, 0, 0, 1, "他行信用貸款 1 筆，繳款正常（示範）");
  run(ctx, "INSERT INTO credit_bureau VALUES (?,?,?,?,?,?)", "C008", 6_000_000, 0, 0, 2, "他行中期擔保放款 1 筆，繳款正常（示範）");
  run(ctx, "INSERT INTO credit_bureau VALUES (?,?,?,?,?,?)", "C004", 0, 0, 0, 0, "無授信紀錄（示範）");
}

/** Industry risk class (示範, seeded). */
export const INDUSTRY_RISK: Record<string, { level: "low" | "medium" | "high"; points: number; note: string; note_en?: string }> = {
  F102170: { level: "medium", points: 6, note: "食品批發：毛利薄、受原料價格影響（示範）", note_en: "Food wholesale: thin margins, exposed to input prices (demo)" },
  F401010: { level: "medium", points: 6, note: "國際貿易：匯率與交期風險（示範）", note_en: "International trade: FX and lead-time risk (demo)" },
  CB01010: { level: "low", points: 8, note: "機械設備製造：訂單能見度較佳（示範）", note_en: "Machinery manufacturing: good order visibility (demo)" },
  I301010: { level: "medium", points: 7, note: "資訊軟體服務：成長快、可擔保資產少，看合約與客戶集中度（示範）", note_en: "Software and IT services: fast growth, few pledgeable assets; watch contracts and customer concentration (demo)" },
  JZ99990: { level: "medium", points: 6, note: "其他服務業：差異大，依實際營運與現金流判斷（示範）", note_en: "Other services: varies widely; judged on actual operations and cash flow (demo)" },
};
export const RATE_BAND: Record<string, string> = { A: "2.0–2.4%", B: "2.4–2.9%", C: "2.9–3.6%", D: "3.6–4.8%", E: "不建議無擔保授信" };
export const RATE_BAND_EN: Record<string, string> = { ...RATE_BAND, E: "No unsecured lending advised" };
const LIMIT_FACTOR: Record<string, number> = { A: 1, B: 0.95, C: 0.9, D: 0.6, E: 0 };
/** 分層核決權限 (示範: demo thresholds, not Hua Nan's real delegation table). Deterministic; the AI never decides.
 *  T1: ≤ NT$1M, grade A–C, within the suggested limit and 信保-eligible → one officer, one click.
 *  T2: ≤ NT$5M, or at most 20% over the suggested limit → officer + branch manager.
 *  T3: > NT$5M, grade D/E, or more than 20% over the suggested limit → officer + manager + credit committee, with an AI 5P memo.
 *  A risk flag (overdue receivables > 30%, a 警示 hit, a said-vs-done mismatch) bumps the case up one tier. */
export const TIER_T1_MAX = 1_000_000, TIER_T2_MAX = 5_000_000, TIER_OVER_LIMIT = 0.2;
export const SIGNOFF_ROLES = {
  officer: { role: "officer", zh: "經辦", en: "Officer" },
  manager: { role: "manager", zh: "主管", en: "Branch manager" },
  committee: { role: "committee", zh: "授審會", en: "Credit committee" },
} as const;
const TIER_SIGNOFFS: Record<string, string[]> = { T1: ["officer"], T2: ["officer", "manager"], T3: ["officer", "manager", "committee"] };
const FLAG_TEXT: Record<string, { zh: string; en: string }> = {
  overdue: { zh: "逾期應收超過 30%", en: "Overdue receivables above 30%" },
  watchlist: { zh: "警示帳戶命中", en: "Watch-list hit" },
  mismatch: { zh: "客戶所說與動作不一致", en: "What the customer said differs from the action" },
};
export function approvalTier(amount: number, grade: string, suggestedLimit: number, flags: string[] = [], guaranteeEligible = true): Row {
  const over = suggestedLimit > 0 ? (amount - suggestedLimit) / suggestedLimit : amount > 0 ? Number.POSITIVE_INFINITY : 0;
  const reasons: { zh: string; en: string }[] = [];
  let tier: number;
  if (amount > TIER_T2_MAX || grade === "D" || grade === "E" || over > TIER_OVER_LIMIT) {
    tier = 3;
    if (amount > TIER_T2_MAX) reasons.push({ zh: `金額超過 NT$${fmt0(TIER_T2_MAX)}`, en: `Amount above NT$${fmt0(TIER_T2_MAX)}` });
    if (grade === "D" || grade === "E") reasons.push({ zh: `評等 ${grade}`, en: `Grade ${grade}` });
    if (over > TIER_OVER_LIMIT) reasons.push({ zh: `超過建議額度 ${Math.round(over * 100)}%（> 20%）`, en: `${Math.round(over * 100)}% above the suggested limit (> 20%)` });
  } else if (amount > TIER_T1_MAX || over > 0 || !guaranteeEligible) {
    tier = 2;
    if (amount > TIER_T1_MAX) reasons.push({ zh: `金額超過 NT$${fmt0(TIER_T1_MAX)}`, en: `Amount above NT$${fmt0(TIER_T1_MAX)}` });
    if (over > 0) reasons.push({ zh: `超過建議額度 ${Math.round(over * 100)}%（≤ 20%）`, en: `${Math.round(over * 100)}% above the suggested limit (≤ 20%)` });
    if (!guaranteeEligible) reasons.push({ zh: "不符信保即時保", en: "Not eligible for the instant guarantee" });
  } else {
    tier = 1;
    reasons.push({ zh: `NT$${fmt0(TIER_T1_MAX)} 以內、評等 ${grade}、在建議額度內、符合信保`, en: `Within NT$${fmt0(TIER_T1_MAX)}, grade ${grade}, within the suggested limit, guarantee-eligible` });
  }
  const base = tier;
  const hits = [...new Set(flags)].filter((f) => FLAG_TEXT[f]);
  if (hits.length && tier < 3) tier += 1;
  for (const f of hits) reasons.push({ zh: `風險加級：${FLAG_TEXT[f].zh}`, en: `Raised one tier: ${FLAG_TEXT[f].en}` });
  const id = `T${tier}`;
  return { tier: id, base_tier: `T${base}`, bumped: tier > base, flags: hits, grade, suggested_limit: suggestedLimit, amount, guarantee_eligible: guaranteeEligible, over_limit: Number.isFinite(over) ? Math.round(over * 1000) / 1000 : null,
    required_signoffs: TIER_SIGNOFFS[id].map((r) => SIGNOFF_ROLES[r as keyof typeof SIGNOFF_ROLES]), reasons, memo_5p: tier === 3,
    thresholds: [TIER_T1_MAX, TIER_T2_MAX], demo: true };
}
/** Which sign-off role a reviewer name stands for (the console's reviewer picker: 經辦 / 主管 / 授審會). */
export function signoffRole(reviewer: string): string {
  const r = String(reviewer || "");
  if (/授審|committee|委員會/i.test(r)) return "committee";
  if (/主管|manager|經理|科長/i.test(r)) return "manager";
  return "officer";
}
/** The AI's 5P credit memo (People, Purpose, Payment, Protection, Perspective), built only from the scorecard. */
export function memo5p(a: Row, amount: number, purpose: string): Row {
  const f = (k: string) => (a.factors as Factor[]).find((x) => x.key === k);
  const line = (k: string) => { const x = f(k); return x ? `${x.label_zh} ${x.display}（${x.points}/${x.max}）` : "—"; };
  const lineEn = (k: string) => { const x = f(k); return x ? `${x.label_en} ${x.display_en ?? x.display} (${x.points}/${x.max})` : "—"; };
  return {
    title: "【AI 草擬 5P 徵信摘要，請核閱】", title_en: "AI-drafted 5P credit memo (for review)",
    items: [
      { p: "People", zh: `${String(a.company)}・${line("jcic")}`, en: `${String(a.company)} · ${lineEn("jcic")}` },
      { p: "Purpose", zh: `${purpose}・申貸 NT$${fmt0(amount)}`, en: `Working capital · requested NT$${fmt0(amount)}` },
      { p: "Payment", zh: `${line("dscr")}・${line("receivables")}`, en: `${lineEn("dscr")} · ${lineEn("receivables")}` },
      { p: "Protection", zh: `信保保證（示範）・${line("leverage")}`, en: `SMEG guarantee (demo) · ${lineEn("leverage")}` },
      { p: "Perspective", zh: `${line("industry")}・${line("stability")}`, en: `${lineEn("industry")} · ${lineEn("stability")}` },
    ],
  };
}
/** Suggested limit never exceeds this share of annual revenue (示範). */
export const REVENUE_CAP = 0.3;
export const gradeOf = (score: number) => (score >= 85 ? "A" : score >= 72 ? "B" : score >= 60 ? "C" : score >= 45 ? "D" : "E");

export type Factor = { pending?: boolean; key: string; label_zh: string; label_en: string; display: string; display_en?: string; reason_en?: string; points: number; max: number;
  level: "strong" | "fair" | "weak"; reason_zh: string; improve_zh: string | null; improve_en: string | null; external: boolean; src: string[] };
const lvl = (p: number, max: number): Factor["level"] => (p >= max * 0.8 ? "strong" : p >= max * 0.45 ? "fair" : "weak");
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

/** The full bank-side assessment, or {error}. Deterministic: same data in, same grade out. */
export function creditAssessment(ctx: Ctx, cid: string | null, opts: { audience?: "bank" | "sme" } = {}): Row {
  // The SME view never touches 聯徵, even after the customer authorised the credit inquiry.
  const useJcic = opts.audience !== "sme" && jcicAuthorised(ctx, cid);
  const hr = healthReport(ctx, cid);
  if ("error" in hr) return hr;
  const p = one(ctx, "SELECT * FROM company_profiles WHERE customer_id=?", cid) as Row;
  const v = (k: string) => (hr.rows as Row[]).find((r) => r.key === k)?.value as Row;
  const fin = v("financials"), atp = v("ability_to_pay");
  const revenue = Number(fin.revenue_12m);
  const c = one(ctx, "SELECT * FROM sme_cases WHERE customer_id=? ORDER BY id DESC LIMIT 1", cid);
  const loan = c?.loan ? (JSON.parse(String(c.loan)) as Row) : null;
  const loanAmt = loan ? Number(loan.amount) : 0;
  const payment = loan ? Math.round(annuityPayment(loanAmt, LOAN_RATE, LOAN_TERM_MONTHS)) : 0;
  const bureau = useJcic ? (one(ctx, "SELECT * FROM credit_bureau WHERE customer_id=?", cid) ?? { debt_balance: 0, late_12m: 0, bounced: 0, inquiries_3m: 0, note: "查無資料" }) : null;
  const obDebt = Number(p.debt_service_monthly ?? 0) * OB_DEBT_MONTHS;
  const debtBalance = bureau ? Number(bureau.debt_balance) : obDebt;
  const debtSrc = bureau ? "jcic" : "ob";
  const factors: Factor[] = [];
  const F = (f: Omit<Factor, "level">) => factors.push({ ...f, level: lvl(f.points, f.max) });

  // 1. DSCR, pro forma with the requested loan
  const d = dscr(Number(atp.nocf_monthly), Number(atp.debt_service_monthly) + payment);
  const dp = d === null ? 25 : d >= 2 ? 25 : d >= 1.5 ? 18 : d >= 1.25 ? 12 : d >= 1 ? 6 : 0;
  F({ key: "dscr", label_zh: "償債能力 DSCR", label_en: "Debt service cover (DSCR)", display: d === null ? "無負債" : `${d}${loan ? "（含本次申貸）" : ""}`,
    display_en: d === null ? "No debt" : `${d}${loan ? " (incl. this loan)" : ""}`,
    points: dp, max: 25, reason_zh: `每月營業現金流 NT$${fmt0(Number(atp.nocf_monthly))} ÷ 每月還款 NT$${fmt0(Number(atp.debt_service_monthly) + payment)}`,
    reason_en: `Monthly operating cash flow NT$${fmt0(Number(atp.nocf_monthly))} ÷ monthly debt service NT$${fmt0(Number(atp.debt_service_monthly) + payment)}`,
    improve_zh: dp < 25 ? "提高毛利或降低固定支出，可提升每月可還款能力" : null,
    improve_en: dp < 25 ? "Raising margins or trimming fixed costs lifts monthly debt-service capacity" : null, external: false, src: ["einv", "ob", "calc"] });
  // 2. Leverage
  const lev = revenue > 0 ? (debtBalance + loanAmt) / revenue : 1;
  const lp = lev < 0.1 ? 15 : lev < 0.25 ? 10 : lev < 0.5 ? 5 : 1;
  F({ key: "leverage", label_zh: "負債比（負債 ÷ 營收）", label_en: "Leverage (debt ÷ revenue)", display: pct(lev), points: lp, max: 15,
    reason_zh: bureau ? `既有借款（聯徵）NT$${fmt0(debtBalance)}＋本次 NT$${fmt0(loanAmt)}，年營收 NT$${fmt0(revenue)}`
      : `既有借款（依他行還款推估）NT$${fmt0(debtBalance)}＋本次 NT$${fmt0(loanAmt)}，年營收 NT$${fmt0(revenue)}`,
    reason_en: `${bureau ? "Existing borrowing (JCIC)" : "Existing borrowing (estimated from other-bank repayments)"} NT$${fmt0(debtBalance)} + this loan NT$${fmt0(loanAmt)}; annual revenue NT$${fmt0(revenue)}`,
    improve_zh: lp < 15 ? "降低既有借款餘額可改善此因子" : null, improve_en: lp < 15 ? "Paying down existing borrowing improves this factor" : null,
    external: false, src: [debtSrc, "f401", "calc"] });
  // 3. Receivables (days and overdue share)
  const ar = all(ctx, "SELECT * FROM invoices WHERE customer_id=? AND kind='ar' AND status='open'", cid);
  const ck = computeCheckup(ctx, cid);
  const arOpen = ar.reduce((t, r) => t + Number(r.amount), 0);
  const overdue = Number(ck.overdue_total ?? 0);
  const share = arOpen > 0 ? overdue / arOpen : 0;
  const days = revenue > 0 ? Math.round(arOpen / (revenue / 365)) : 0;
  const rp = share < 0.1 ? 20 : share < 0.25 ? 14 : share < 0.5 ? 8 : 2;
  F({ key: "receivables", label_zh: "應收帳款品質", label_en: "Receivables quality", display: `${days} 天；逾期 ${pct(share)}`, points: rp, max: 20,
    display_en: `${days} days; ${pct(share)} overdue`,
    reason_zh: `未收應收 NT$${fmt0(arOpen)}，其中逾期 NT$${fmt0(overdue)}`, reason_en: `Open receivables NT$${fmt0(arOpen)}, of which NT$${fmt0(overdue)} overdue`,
    improve_zh: overdue > 0 ? `收回逾期帳款 NT$${fmt0(overdue)} 可改善此因子` : null,
    improve_en: overdue > 0 ? `Collecting the overdue NT$${fmt0(overdue)} improves this factor` : null, external: false, src: ["einv", "calc"] });
  // 4. Revenue stability (coefficient of variation across the 401 periods)
  const sales = (fin.periods as Row[]).map((r) => Number(r.sales));
  const mean = sales.reduce((t, x) => t + x, 0) / sales.length;
  const cv = mean > 0 ? Math.sqrt(sales.reduce((t, x) => t + (x - mean) ** 2, 0) / sales.length) / mean : 1;
  const sp = cv < 0.1 ? 15 : cv < 0.2 ? 10 : cv < 0.35 ? 5 : 1;
  F({ key: "stability", label_zh: "營收穩定度", label_en: "Revenue stability", display: `變異係數 ${pct(cv)}`, display_en: `Coefficient of variation ${pct(cv)}`, points: sp, max: 15,
    reason_zh: `近 ${sales.length} 期 401 銷售額波動`, reason_en: `Sales variation across the last ${sales.length} VAT periods`, improve_zh: sp < 15 ? "分散客戶與季節性，可提高營收穩定度" : null,
    improve_en: sp < 15 ? "Spreading customers and seasons steadies revenue" : null, external: false, src: ["f401", "calc"] });
  // 5. 聯徵 history: only after the credit-inquiry consent; before that it is shown as pending and left out of the score.
  if (bureau) {
    let jp = Number(bureau.late_12m) === 0 && Number(bureau.bounced) === 0 ? 15 : Number(bureau.late_12m) <= 1 && Number(bureau.bounced) === 0 ? 9 : 2;
    if (Number(bureau.inquiries_3m) > 3) jp = Math.max(0, jp - 3);
    F({ key: "jcic", label_zh: "聯徵信用紀錄", label_en: "Credit bureau (JCIC) history", display: `遲繳 ${String(bureau.late_12m)}；退票 ${String(bureau.bounced)}；近 3 月查詢 ${String(bureau.inquiries_3m)}`,
      display_en: `Late ${String(bureau.late_12m)}; bounced ${String(bureau.bounced)}; inquiries (3 months) ${String(bureau.inquiries_3m)}`,
      points: jp, max: 15, reason_zh: String(bureau.note), reason_en: "JCIC report (demo)", improve_zh: null, improve_en: null, external: false, src: ["jcic"] });
  } else if (opts.audience !== "sme") {
    factors.push({ key: "jcic", label_zh: "聯徵信用紀錄", label_en: "Credit bureau (JCIC) history", display: "待授權查詢", display_en: "Awaiting authorisation", points: 0, max: 0, level: "fair",
      reason_zh: "客戶申請貸款並同意聯徵查詢後，由行員查詢；未納入評分", reason_en: "Staff check it after the customer applies and consents; not in the score", improve_zh: null, improve_en: null, external: false, src: ["jcic"], pending: true } as Factor);
  }
  // 6. Industry risk
  const ir = INDUSTRY_RISK[String(p.industry_code)] ?? { level: "medium", points: 6, note: "查無同業分類（示範）" };
  F({ key: "industry", label_zh: "產業風險", label_en: "Industry risk", display: { low: "低", medium: "中", high: "高" }[ir.level],
    display_en: { low: "Low", medium: "Medium", high: "High" }[ir.level], points: ir.points, max: 10,
    reason_zh: ir.note, reason_en: (ir as { note_en?: string }).note_en ?? "Industry not classified (demo)", improve_zh: null, improve_en: null, external: false, src: ["bench"] });
  // External, bank-side factors (only when public data exists: a listed company)
  for (const x of externalFactors(ctx, cid)) F(x as unknown as Omit<Factor, "level">);

  const sum = factors.reduce((t, f) => t + f.points, 0), max = factors.reduce((t, f) => t + f.max, 0);
  const score = Math.round((100 * sum) / max);
  const grade = gradeOf(score);
  const affordable = Number(atp.affordable_loan);
  const revenueCap = Math.floor((revenue * REVENUE_CAP) / 10_000) * 10_000;
  const limit = Math.min(Math.floor((affordable * LIMIT_FACTOR[grade]) / 10_000) * 10_000, revenueCap);
  const topShare = Number(one(ctx, "SELECT top_buyer_share FROM einvoice_summary WHERE customer_id=?", cid)?.top_buyer_share ?? 0);
  const alerts: Row[] = [];
  if (ck.first_negative_date) alerts.push({ zh: `現金預計 ${String(ck.first_negative_date)} 轉負（最大缺口 NT$${fmt0(Number(ck.cash_gap))}）：撥款後追蹤帳戶低點`,
    en: `Cash turns negative on ${String(ck.first_negative_date)} (largest gap NT$${fmt0(Number(ck.cash_gap))}): watch the account low after drawdown`, level: "high" });
  if (share >= 0.25) alerts.push({ zh: `逾期應收占 ${pct(share)}：每月追蹤是否上升`, en: `Overdue receivables at ${pct(share)}: check monthly whether it rises`, level: "medium" });
  if (topShare >= 0.2) alerts.push({ zh: `最大客戶占營收 ${pct(topShare)}：集中度風險`, en: `Largest customer is ${pct(topShare)} of revenue: concentration risk`, level: "medium" });
  for (const a of externalAlerts(factors)) alerts.push(a);
  const products: Row[] = [
    { product: "信保「即時保」週轉金", product_en: "SMEG instant-guarantee working capital", fit: loanAmt <= INSTANT_GUARANTEE_CAP && debtBalance < 1_000_000,
      reason: loanAmt <= INSTANT_GUARANTEE_CAP ? "首次送保、NT$100 萬以內、保證成數 95%（示範）" : "申貸額超過即時保上限",
      reason_en: loanAmt <= INSTANT_GUARANTEE_CAP ? "First guarantee, up to NT$1M, 95% cover (demo)" : "Above the instant-guarantee cap" },
    { product: "一般週轉金貸款", product_en: "Standard working-capital loan", fit: grade <= "C", reason: grade <= "C" ? `評等 ${grade}，可依額度承作` : `評等 ${grade}，建議搭配擔保或信保`,
      reason_en: grade <= "C" ? `Grade ${grade}: can lend within the limit` : `Grade ${grade}: pair with collateral or a guarantee` },
    { product: "應收帳款承購", product_en: "Receivables factoring", fit: arOpen > 0 && (share >= 0.25 || topShare >= 0.2),
      reason: arOpen > 0 ? `應收 NT$${fmt0(arOpen)}${topShare >= 0.2 ? `，最大買方占 ${pct(topShare)}` : ""}；承購可加速回收、免追索需無商業糾紛` : "無應收帳款",
      reason_en: arOpen > 0 ? `Receivables NT$${fmt0(arOpen)}${topShare >= 0.2 ? `, largest buyer ${pct(topShare)}` : ""}; factoring speeds collection (non-recourse needs no trade disputes)` : "No receivables" },
  ];
  return {
    customer_id: cid, company: p.company, score, grade, rate_band: RATE_BAND[grade], rate_band_en: RATE_BAND_EN[grade], suggested_limit: limit, requested: loanAmt || null,
    limit_basis: `取低者：DSCR ≥ 1.25 可負擔額 NT$${fmt0(affordable)} × 評等係數 ${LIMIT_FACTOR[grade]}；年營收 30% 上限 NT$${fmt0(revenueCap)}（示範）`,
    limit_basis_en: `Lower of: affordable at DSCR ≥ 1.25 NT$${fmt0(affordable)} × grade factor ${LIMIT_FACTOR[grade]}; 30% of annual revenue NT$${fmt0(revenueCap)} (demo)`,
    affordable, revenue_cap: revenueCap, limit_factor: LIMIT_FACTOR[grade],
    tier: approvalTier(loanAmt || limit, grade, limit, share > 0.3 ? ["overdue"] : [], loanAmt <= INSTANT_GUARANTEE_CAP && debtBalance < 1_000_000),
    factors, alerts, products, demo: true,
    jcic: bureau ? "authorised" : "pending", jcic_line: JCIC_LINE,
    note: "透明計分卡（示範）：每一因子顯示分數與理由；授信決定由行員作成，AI 不核准。",
  };
}

function externalAlerts(factors: Factor[]): Row[] {
  return factors.filter((f) => f.external && f.level === "weak").map((f) => ({ zh: `外部資訊：${f.label_zh} 偏弱（${f.display}）`,
    en: `${f.label_en} is weak (${f.display_en ?? f.display})`, level: "medium" }));
}

/** The SME's view: what drives its risk and how to improve. No points, score, grade, limit or price. */
export function smeFactors(a: Row): Row {
  if ("error" in a) return a;
  const factors = (a.factors as Factor[]).filter((f) => !f.external && f.key !== "jcic")
    .map((f) => ({ key: f.key, label_zh: f.label_zh, label_en: f.label_en, display: f.display, display_en: f.display_en, level: f.level,
      improve_zh: f.improve_zh, improve_en: f.improve_en, src: f.src }));
  return { company: a.company, factors,
    note: "這些是影響貴公司融資條件的因素與改善方向；核貸與利率由本行審核決定。聯徵由行員於授權後查詢。",
    note_en: "These are the factors that shape your financing terms and how to improve them. The bank decides approval and pricing; JCIC is checked by staff after your authorisation." };
}

function getCreditFactors(ctx: Ctx, s: Session): Row {
  const e = needVerified(s);
  if (e) return e;
  if (!one(ctx, "SELECT 1 AS x FROM company_profiles WHERE customer_id=?", s.customer_id)) return { error: "NOT_BUSINESS_CUSTOMER" };
  return smeFactors(creditAssessment(ctx, s.customer_id, { audience: "sme" }));
}

export const TOOLS: Record<string, Tool> = {
  get_credit_factors: { fn: (ctx, s) => getCreditFactors(ctx, s), required: [], optional: [] },
};
