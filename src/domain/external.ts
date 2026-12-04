// External information for ONE demo case: C008 北辰精密科技 (fictional; 興櫃 ticker 9999, 示範). The data is seeded but
// shaped like the real public sources (TWSE/TPEx OpenAPI, MOPS 公開資訊觀測站, 商工登記 open data). Production would call
// those APIs (the repo's AlphaTecx harvester already ingests TWSE/MOPS); nothing is scraped. News items are signals to
// check, never conclusions. External credit factors are bank-side only.
import type { Ctx, Row } from "./util.ts";
import { addDays, fmt0, one, pyDumps, run, today } from "./util.ts";
import type { Session, Tool } from "./bank.ts";
import { needVerified } from "./bank.ts";

export const LISTED_ID = "C008";
export const TICKER = "9999";
export const LISTED_PHONE = "0911666888";
export const LISTED_BIRTHDAY = "1975-02-20";
export const LISTED_OTHER_BANK = "5522-7070-8800";

export const SOURCES = {
  price: "櫃買中心 TPEx OpenAPI 興櫃行情（示範資料）",
  mops: "公開資訊觀測站 MOPS 財務報告／月營收（示範資料）",
  registry: "經濟部 商工登記公示資料 Open Data（示範資料）",
  news: "新聞與公開資訊彙整（示範資料）",
};
export const SOURCES_EN = {
  price: "TPEx OpenAPI emerging-board quotes (demo data)",
  mops: "MOPS financial reports / monthly revenue (demo data)",
  registry: "MOEA company registry open data (demo data)",
  news: "News and public filings (demo data)",
};

/** Seeds C008 (customer, accounts, company data, 401, e-invoices, invoices). Called from runtime.resetAll. */
export function seed(ctx: Ctx): void {
  run(ctx, "INSERT INTO customers VALUES (?,?,?,?,?,?,?,?,?,?)",
    LISTED_ID, "北辰精密科技股份有限公司（負責人 周文彥）", "D121456789", LISTED_PHONE, LISTED_BIRTHDAY,
    "wenyen.chou@beichen-precision.example.tw", "PROSPECT", "潛在客戶,興櫃(示範),精密機械,他行往來",
    pyDumps({ R: 0, F: 0, M: 0 }), "zh-TW");
  run(ctx, "INSERT INTO prefs VALUES (?,?,?,?,?,?,?)", LISTED_ID, 0, 0, 0, 0, 0, 0);
  run(ctx, "INSERT INTO accounts VALUES (?,?,?,?,?)", LISTED_OTHER_BANK, LISTED_ID, "他行活存（開放銀行 第二階段 示範）", "TWD", 9_800_000);
  const T = today(ctx);
  const d = (n: number) => addDays(T, n);
  for (const r of [
    ["ar", "台灣半導體設備股份有限公司", 6_200_000, d(-50), d(-5), "open"],
    ["ar", "東亞自動化股份有限公司", 4_100_000, d(-20), d(25), "open"],
    ["ap", "精密鋼材股份有限公司", 5_400_000, d(-10), d(20), "open"],
  ] as const) {
    run(ctx, "INSERT INTO invoices (customer_id, kind, counterparty, amount, issued, due, status) VALUES (?,?,?,?,?,?,?)", LISTED_ID, ...r);
  }
  const periods = ["2025-11/12", "2026-01/02", "2026-03/04", "2026-05/06", "2026-07/08", "2026-09/10"];
  const sales = [36_000_000, 34_500_000, 38_000_000, 40_500_000, 39_000_000, 42_000_000];
  periods.forEach((p, i) => {
    const purch = Math.round(sales[i] * 0.68);
    run(ctx, "INSERT INTO sme_401 VALUES (?,?,?,?,?,?)", LISTED_ID, p, sales[i], Math.round(sales[i] * 0.05), purch, Math.round(purch * 0.05));
  });
  run(ctx, "INSERT INTO einvoice_summary VALUES (?,?,?,?,?,?)", LISTED_ID, 12, 230_000_000, 158_700_000, "台灣半導體設備股份有限公司", 0.31);
  run(ctx, "INSERT INTO company_profiles VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    LISTED_ID, "北辰精密科技股份有限公司", "90080088", "股份有限公司", "2012-06-01", 180_000_000, "周文彥",
    "臺中市西屯區示範路 8 號（示範）", pyDumps(["CB01010 機械設備製造業"]), 120,
    pyDumps([{ name: "周文彥", role: "董事長（代表人）", share: 0.32 }, { name: "北辰投資股份有限公司", role: "法人股東", share: 0.28 }]),
    "經濟部商工登記公示資料（示範）",
    pyDumps([{ label: "薪資（120 人）", amount: 3_600_000, days: [10, 40] }, { label: "廠房租金", amount: 500_000, days: [25, 55] }]),
    "CB01010", 600_000, 180_000);
}

/** Six months of weekly closes (deterministic), shaped like an OpenAPI daily-quote series sampled weekly. */
function priceSeries(ctx: Ctx): Row[] {
  const T = today(ctx);
  const out: Row[] = [];
  for (let w = 25; w >= 0; w--) {
    const base = 48 + (25 - w) * 0.42 + Math.sin(w / 2.2) * 2.4 - (w < 4 ? (4 - w) * 0.9 : 0);
    out.push({ date: addDays(T, -7 * w), close: Math.round(base * 10) / 10 });
  }
  return out;
}

export function externalProfile(ctx: Ctx, cid: string | null): Row | null {
  if (cid !== LISTED_ID) return null;
  const prices = priceSeries(ctx);
  const last = Number(prices[prices.length - 1].close), first = Number(prices[0].close);
  const shares = 18_000_000; // 18,000 張
  return {
    company: "北辰精密科技股份有限公司", ticker: TICKER, market: "興櫃（示範）", market_en: "Emerging board (demo)", demo: true,
    stock: { prices, last_close: last, change_6m: Math.round((last / first - 1) * 1000) / 1000,
      avg_daily_turnover: 6_800_000, market_cap: Math.round(last * shares), shares, src: SOURCES.price, src_en: SOURCES_EN.price },
    financials: { src: SOURCES.mops, src_en: SOURCES_EN.mops, quarters: [
      { q: "2025Q4", revenue: 52_800_000, gross_margin: 0.302, eps: 0.62, debt_ratio: 0.41 },
      { q: "2026Q1", revenue: 54_100_000, gross_margin: 0.309, eps: 0.71, debt_ratio: 0.42 },
      { q: "2026Q2", revenue: 59_900_000, gross_margin: 0.314, eps: 0.83, debt_ratio: 0.44 },
      { q: "2026Q3", revenue: 61_200_000, gross_margin: 0.311, eps: 0.86, debt_ratio: 0.45 },
    ], monthly_revenue_yoy: 0.124, monthly_revenue_month: "2026-10", filings_on_time: 4, filings_due: 4 },
    registry: { src: SOURCES.registry, src_en: SOURCES_EN.registry, capital: 180_000_000, representative: "周文彥", founded: "2012-06-01",
      changes: [{ date: addDays(today(ctx), -120), item: "資本額增加 NT$1.5 億 → NT$1.8 億（現金增資）", item_en: "Capital raised NT$150M → NT$180M (cash issue)" },
        { date: addDays(today(ctx), -400), item: "營業項目新增 CB01010", item_en: "Business scope adds CB01010" }] },
    signals: { src: SOURCES.news, src_en: SOURCES_EN.news, note: "以下為待查核訊號，不是結論。", note_en: "Signals to check, not conclusions.", items: [
      { date: addDays(today(ctx), -9), tone: "positive", text: "北辰精密 獲國內半導體設備廠追加訂單（示範新聞）", text_en: "Beichen Precision wins a follow-on order from a domestic chip-equipment maker (demo news)" },
      { date: addDays(today(ctx), -23), tone: "neutral", text: "櫃買中心公告：北辰精密 第三季財報經會計師核閱，無保留意見（示範）", text_en: "TPEx notice: Q3 statements reviewed by the auditor, unqualified (demo)" },
      { date: addDays(today(ctx), -41), tone: "watch", text: "最大客戶營收占比逾三成，集中度偏高（分析師評論，示範）", text_en: "Largest customer is over 30% of revenue: high concentration (analyst comment, demo)" },
    ] },
  };
}

/** Bank-side external factors for the scorecard (empty unless public data exists). */
export function externalFactors(ctx: Ctx, cid: string | null): Row[] {
  const x = externalProfile(ctx, cid);
  if (!x) return [];
  const st = x.stock as Row, fin = x.financials as Row;
  const to = Number(st.avg_daily_turnover), yoy = Number(fin.monthly_revenue_yoy), onTime = Number(fin.filings_on_time) / Number(fin.filings_due);
  const lp = to >= 10_000_000 ? 5 : to >= 1_000_000 ? 3 : 1;
  const mp = yoy > 0.1 ? 5 : yoy > 0 ? 3 : 1;
  const dp = onTime >= 1 ? 5 : onTime >= 0.75 ? 3 : 1;
  return [
    { key: "ext_liquidity", label_zh: "外部：股票流動性", label_en: "External: market liquidity", display: `日均成交 NT$${fmt0(to)}`, display_en: `Avg daily turnover NT$${fmt0(to)}`, points: lp, max: 5,
      reason_zh: "興櫃日均成交金額（示範）", reason_en: "Emerging-board average daily turnover (demo)", improve_zh: null, improve_en: null, external: true, src: ["price"] },
    { key: "ext_momentum", label_zh: "外部：營收動能", label_en: "External: revenue momentum", display: `月營收年增 ${(yoy * 100).toFixed(1)}%`, display_en: `Monthly revenue +${(yoy * 100).toFixed(1)}% YoY`, points: mp, max: 5,
      reason_zh: `MOPS ${String(fin.monthly_revenue_month)} 月營收（示範）`, reason_en: `MOPS monthly revenue ${String(fin.monthly_revenue_month)} (demo)`, improve_zh: null, improve_en: null, external: true, src: ["mops"] },
    { key: "ext_disclosure", label_zh: "外部：資訊揭露品質", label_en: "External: disclosure quality", display: `近 4 季準時申報 ${String(fin.filings_on_time)}/${String(fin.filings_due)}`,
      display_en: `Filed on time ${String(fin.filings_on_time)}/${String(fin.filings_due)} (4 quarters)`,
      points: dp, max: 5, reason_zh: "財報申報時效與會計師意見（示範）", reason_en: "Filing timeliness and auditor opinion (demo)", improve_zh: null, improve_en: null, external: true, src: ["mops"] },
  ];
}

function gatherExternalProfile(ctx: Ctx, s: Session): Row {
  const e = needVerified(s);
  if (e) return e;
  const x = externalProfile(ctx, s.customer_id);
  if (!x) return { error: "NO_PUBLIC_DATA", message: "此客戶非公開發行／上市櫃公司，無公開市場資料可彙整（示範僅支援北辰精密）。" };
  return { ...x, note: "公開資訊彙整（示範資料，格式比照 TPEx OpenAPI、MOPS、商工登記）；新聞為待查核訊號，非結論；非投資建議。" };
}

export const TOOLS: Record<string, Tool> = {
  gather_external_profile: { fn: (ctx, s) => gatherExternalProfile(ctx, s), required: [], optional: [] },
};

/** Is this customer the demo listed company? (one() keeps the import used for future lookups.) */
export const isListed = (ctx: Ctx, cid: string | null) => Boolean(cid === LISTED_ID && one(ctx, "SELECT 1 AS x FROM customers WHERE id=?", cid));
