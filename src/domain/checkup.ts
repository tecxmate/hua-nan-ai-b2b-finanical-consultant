// Anonymous SME check-up (/check): five taps, from anyone who scans the QR code on the projector.
//
// Privacy: only the five option codes are stored, with the time and the derived grade. No name, no company, no
// free text, no IP, no cookie id: a row cannot be traced back to a person or a browser. The quota counters that stop
// spam live in another table (limiter-do.ts) and are never joined to these rows.
//
// The SME is shown advice only. The grade (A–E) is shown only on the bank side, and only as totals. It is a demo
// mapping from the answers below, not the scorecard in credit.ts, which needs real financial statements.
import type { Db } from "./util.ts";

export const QUESTIONS = {
  ind: ["mfg", "trade", "food", "tech", "other"], // industry
  rev: ["lt10", "m10_50", "m50_200", "gt200"], // yearly revenue, NT$ millions
  prob: ["cash", "late", "fx", "cost", "none"], // the biggest money problem
  ar: ["lt10", "p10_30", "gt30", "unknown"], // share of receivables that are overdue
  fx: ["no", "some", "often"], // paid or paying in foreign currency
} as const;
type Q = typeof QUESTIONS;
export type Answers = { [K in keyof Q]: Q[K][number] };
export type Grade = "A" | "B" | "C" | "D" | "E";
export const GRADES: Grade[] = ["A", "B", "C", "D", "E"];

/** Exactly the five known keys with known values, or null. Anything else in the body is ignored. */
export function parseAnswers(v: unknown): Answers | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, allowed] of Object.entries(QUESTIONS)) {
    const x = o[k];
    if (typeof x !== "string" || !(allowed as readonly string[]).includes(x)) return null;
    out[k] = x;
  }
  return out as Answers;
}

// Risk points per answer (demo). The industry carries no points: the grade should not depend on the sector alone.
const RISK = {
  prob: { cash: 3, late: 2, fx: 1, cost: 1, none: 0 },
  ar: { lt10: 0, p10_30: 1, gt30: 2, unknown: 1 },
  fx: { no: 0, some: 0, often: 1 },
  rev: { lt10: 1, m10_50: 0, m50_200: 0, gt200: -1 },
} as const;

export function riskPoints(a: Answers): number {
  return RISK.prob[a.prob] + RISK.ar[a.ar] + RISK.fx[a.fx] + RISK.rev[a.rev];
}

/** Demo mapping: 0 or less → A, 1–2 → B, 3 → C, 4–5 → D, 6+ → E. A–C count as investment grade on the bank side. */
export function gradeOf(a: Answers): Grade {
  const r = riskPoints(a);
  return r <= 0 ? "A" : r <= 2 ? "B" : r === 3 ? "C" : r <= 5 ? "D" : "E";
}
export const isInvestmentGrade = (g: string) => g === "A" || g === "B" || g === "C";

/** What the bank would offer for the main problem. */
export const OFFER_FOR = { cash: "loan", late: "receivables", fx: "fx_hedge", cost: "purchase", none: "invest" } as const;
export type Offer = (typeof OFFER_FOR)[keyof typeof OFFER_FOR];
export const OFFERS: Offer[] = ["loan", "receivables", "fx_hedge", "purchase", "invest"];

/** The main problem's offer first, then receivables financing when over 30% is overdue, then FX hedging when the
 *  business deals in foreign currency often. "invest" only when nothing else applies. */
export function offersOf(a: Answers): Offer[] {
  const out: Offer[] = [OFFER_FOR[a.prob]];
  if (a.ar === "gt30") out.push("receivables");
  if (a.fx === "often") out.push("fx_hedge");
  const uniq = [...new Set(out)];
  return uniq.length > 1 ? uniq.filter((o) => o !== "invest") : uniq;
}

export const CHECKUP_SCHEMA =
  "CREATE TABLE IF NOT EXISTS checkups (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, ind TEXT NOT NULL, rev TEXT NOT NULL, " +
  "prob TEXT NOT NULL, ar TEXT NOT NULL, fx TEXT NOT NULL, grade TEXT NOT NULL)";
const KEEP_S = 30 * 86400; // rows older than 30 days are deleted

/** Store one check-up. Returns what the SME is shown: the offers, never the grade. */
export function saveCheckup(db: Db, a: Answers, nowS: number): { offers: Offer[] } {
  db.run("DELETE FROM checkups WHERE ts < ?", nowS - KEEP_S);
  db.run("INSERT INTO checkups (ts, ind, rev, prob, ar, fx, grade) VALUES (?, ?, ?, ?, ?, ?, ?)",
    nowS, a.ind, a.rev, a.prob, a.ar, a.fx, gradeOf(a));
  return { offers: offersOf(a) };
}

export type CheckupStats = {
  n: number; since: number; last_ts: number | null;
  grades: Record<Grade, number>; ig: number; nig: number;
  problems: Record<Answers["prob"], number>; offers: Record<Offer, number>; industries: Record<Answers["ind"], number>;
};

const zeros = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;

/** Totals only, for the bank side. `sinceS` = 0 counts everything kept. */
export function checkupStats(db: Db, sinceS: number): CheckupStats {
  const since = Number.isFinite(sinceS) && sinceS > 0 ? Math.floor(sinceS) : 0;
  const rows = db.all("SELECT ind, rev, prob, ar, fx, grade, ts FROM checkups WHERE ts >= ?", since);
  const s: CheckupStats = {
    n: rows.length, since, last_ts: null,
    grades: zeros(GRADES), ig: 0, nig: 0,
    problems: zeros(QUESTIONS.prob), offers: zeros(OFFERS), industries: zeros(QUESTIONS.ind),
  };
  for (const r of rows) {
    const a = parseAnswers(r);
    if (!a) continue;
    const g = String(r.grade) as Grade;
    if (g in s.grades) s.grades[g]++;
    if (isInvestmentGrade(g)) s.ig++; else s.nig++;
    s.problems[a.prob]++;
    s.industries[a.ind]++;
    for (const o of offersOf(a)) s.offers[o]++;
    const ts = Number(r.ts);
    if (s.last_ts === null || ts > s.last_ts) s.last_ts = ts;
  }
  return s;
}
