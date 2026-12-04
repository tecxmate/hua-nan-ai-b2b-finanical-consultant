// Shared helpers for the domain: DB access, Taipei time, Python-compatible formatting, randomness.
// Pure TS: no Node-only APIs (runs in a Durable Object and in Node tests).

export type Row = Record<string, unknown>;
export interface Db {
  all(sql: string, ...params: unknown[]): Row[];
  run(sql: string, ...params: unknown[]): { lastId: number; changes: number };
}

/** Per-call context: the DB plus the clock (`now`), so tests can move time. */
export type Ctx = { db: Db; now: Date };

/** Only null / number / string reach the driver (node:sqlite rejects booleans and undefined). */
function bind(params: unknown[]): unknown[] {
  return params.map((p) => (p === undefined ? null : typeof p === "boolean" ? (p ? 1 : 0) : p));
}
export function all(ctx: Ctx, sql: string, ...params: unknown[]): Row[] {
  return ctx.db.all(sql, ...bind(params));
}
export function one(ctx: Ctx, sql: string, ...params: unknown[]): Row | null {
  return ctx.db.all(sql, ...bind(params))[0] ?? null;
}
export function run(ctx: Ctx, sql: string, ...params: unknown[]): { lastId: number; changes: number } {
  return ctx.db.run(sql, ...bind(params));
}

// ---------------------------------------------------------------- time (Asia/Taipei, UTC+8, no DST)

const TPE_MS = 8 * 3600 * 1000;
/** "YYYY-MM-DDTHH:MM:SS" Taipei wall clock == Python datetime.now().isoformat(timespec="seconds") on a Taipei box. */
export function tpeIso(d: Date): string {
  return new Date(d.getTime() + TPE_MS).toISOString().slice(0, 19);
}
export function nowIso(ctx: Ctx): string {
  return tpeIso(ctx.now);
}
export function today(ctx: Ctx): string {
  return tpeIso(ctx.now).slice(0, 10);
}
/** Parse a naive Taipei timestamp ("YYYY-MM-DD", "YYYY-MM-DDTHH:MM[:SS]") to epoch ms. */
export function parseTpe(s: string): number {
  const full = s.length === 10 ? s + "T00:00:00" : s;
  return Date.parse(full + "+08:00");
}
export function addDays(dateStr: string, n: number): string {
  const t = Date.parse(dateStr + "T00:00:00Z") + n * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
}
export function shift(d: Date, ms: number): Date {
  return new Date(d.getTime() + ms);
}

// ---------------------------------------------------------------- Python-compatible formatting

/** f"{x:,.0f}" */
export function fmt0(x: number): string {
  const neg = x < 0;
  const s = Math.abs(Math.round(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg && Math.round(x) !== 0 ? "-" : "") + s;
}
/** f"{n:,}" for integers */
export function fmtInt(n: number): string {
  return fmt0(n);
}

/** json.dumps(o, ensure_ascii=False) — Python's ", " / ": " separators. */
export function pyDumps(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return Number.isFinite(v) ? JSON.stringify(v) : v !== v ? "NaN" : v > 0 ? "Infinity" : "-Infinity";
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(pyDumps).join(", ") + "]";
  if (typeof v === "object") {
    return "{" + Object.entries(v as Row).map(([k, x]) => JSON.stringify(k) + ": " + pyDumps(x)).join(", ") + "}";
  }
  return JSON.stringify(String(v));
}

function pyStrRepr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t");
  if (q === "'") out = out.replace(/'/g, "\\'");
  return q + out + q;
}
/** repr() of JSON-ish values, as Python prints a dict in an f-string. */
export function pyRepr(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : v !== v ? "nan" : v > 0 ? "inf" : "-inf";
  if (typeof v === "string") return pyStrRepr(v);
  if (Array.isArray(v)) return "[" + v.map(pyRepr).join(", ") + "]";
  if (typeof v === "object") return "{" + Object.entries(v as Row).map(([k, x]) => pyStrRepr(k) + ": " + pyRepr(x)).join(", ") + "}";
  return String(v);
}
/** str() */
export function pyStr(v: unknown): string {
  return typeof v === "string" ? v : pyRepr(v);
}
/** Python truthiness. */
export function truthy(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (v && typeof v === "object") return Object.keys(v).length > 0;
  return Boolean(v);
}

/** float(x): null when Python would raise TypeError/ValueError. */
export function pyFloat(v: unknown): number | null {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (/^[+-]?(inf|infinity)$/i.test(s)) return s.startsWith("-") ? -Infinity : Infinity;
  if (/^[+-]?nan$/i.test(s)) return NaN;
  if (!/^[+-]?(\d(_?\d)*(\.(\d(_?\d)*)?)?|\.\d(_?\d)*)([eE][+-]?\d(_?\d)*)?$/.test(s)) return null;
  return Number(s.replace(/_/g, ""));
}
/** int(x): null when Python would raise. */
export function pyInt(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? Math.trunc(v) : null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string" && /^\s*[+-]?\d(_?\d)*\s*$/.test(v)) return Number(v.trim().replace(/_/g, ""));
  return null;
}
export function mustInt(v: unknown): number {
  const n = pyInt(v);
  if (n === null) throw new ToolArgError("參數格式不正確：需為整數（expected an integer）");
  return n;
}
export function mustFloat(v: unknown): number {
  const n = pyFloat(v);
  if (n === null) throw new ToolArgError("參數格式不正確：需為數字（expected a number）");
  return n;
}

/** Raised for argument problems; run_tool turns it into BAD_ARGUMENTS (Python: TypeError). */
export class ToolArgError extends Error {}

// ---------------------------------------------------------------- randomness

/** f"{secrets.randbelow(10**6):06d}" via rejection sampling (no modulo bias). */
export function sixDigits(): string {
  const buf = new Uint32Array(1);
  const lim = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < lim) return String(buf[0] % 1_000_000).padStart(6, "0");
  }
}
/** secrets.compare_digest */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** T+n business days (skip Sat/Sun) on a Taipei date string. Holidays are ignored (demo). */
export function addBusinessDays(dateStr: string, n: number): string {
  let d = dateStr;
  let left = n;
  while (left > 0) {
    d = addDays(d, 1);
    const wd = new Date(d + "T00:00:00Z").getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d;
}
/** Digits only, for comparing account numbers typed with or without dashes. */
export const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");

/** User-facing free text from a tool argument: strings as-is, numbers as digits, anything else empty (never "None"/"[object Object]"). */
export function text(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

/** Money amounts: a real JS number, finite and > 0. Strings, booleans, NaN, ±Infinity (incl. 1e309) are refused. */
export function isAmount(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}
export const BAD_AMOUNT_REASON = "金額格式不正確";
export const badAmount = () => ({ error: "BAD_AMOUNT", message: "金額格式不正確（amount must be a finite positive number）" });
