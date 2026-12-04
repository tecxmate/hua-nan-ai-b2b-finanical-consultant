// LimiterDO: ONE global instance (idFromName("global")) holding every demo quota. Same idea as alphatecx web/ Ask
// (lib/ask/quota.ts): count on the server, fail closed, per-visitor cap plus a per-network daily cap on a salted IP
// hash, with the Taipei calendar day in the key so the daily caps reset at 00:00 Asia/Taipei for everyone.
//
// Atomicity: each method is synchronous SQL with no await in between, and a Durable Object runs one event at a time,
// so check-then-increment cannot interleave. Order is tenant → IP → global; a refused request counts nothing.
import { DurableObject } from "cloudflare:workers";
import type { Env } from "./index.ts";
import { type Answers, CHECKUP_SCHEMA, type CheckupStats, type Offer, checkupStats, saveCheckup } from "./domain/checkup.ts";
import type { Db } from "./domain/util.ts";

export type Limits = { tenant: number; ipDaily: number; globalDaily: number };
export type QuotaResult = { allowed: boolean; reason: "tenant" | "network" | "global" | null; left: number };

const TAIPEI_MS = 8 * 3600e3; // Asia/Taipei has no DST
export const taipeiDay = (ms: number = Date.now()): string => new Date(ms + TAIPEI_MS).toISOString().slice(0, 10);

export class LimiterDO extends DurableObject<Env> {
  sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // day = '' for lifetime counters (per tenant); a Taipei date for daily ones.
    this.sql.exec("CREATE TABLE IF NOT EXISTS counters (k TEXT PRIMARY KEY, n INTEGER NOT NULL, day TEXT NOT NULL)");
    // The anonymous check-up answers (src/domain/checkup.ts). Option codes only; never joined to the counters above.
    this.sql.exec(CHECKUP_SCHEMA);
    const sql = this.sql;
    this.db = {
      all: (q, ...p) => [...sql.exec(q, ...p)] as Record<string, unknown>[],
      run: (q, ...p) => ({ lastId: 0, changes: sql.exec(q, ...p).rowsWritten }),
    };
  }

  private db: Db;

  private get(k: string): number {
    const r = [...this.sql.exec<{ n: number }>("SELECT n FROM counters WHERE k = ?", k)];
    return r.length ? Number(r[0].n) : 0;
  }

  private bump(k: string, day: string, by = 1): void {
    this.sql.exec(
      "INSERT INTO counters (k, n, day) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET n = MAX(0, n + excluded.n)",
      k, by, day,
    );
  }

  private purge(today: string): void {
    // Daily rows only need to outlive their day.
    this.sql.exec("DELETE FROM counters WHERE day <> '' AND day < ?", taipeiDay(Date.parse(today) - 86400e3));
  }

  /** Count one model turn (one POST /api/chat). */
  chatTurn(tenant: string, ipHash: string, limits: Limits): QuotaResult {
    const day = taipeiDay();
    this.purge(day);
    const tk = `t:${tenant}`, ik = `i:${ipHash}:${day}`, gk = `g:${day}`;
    const used = this.get(tk);
    if (used >= limits.tenant) return { allowed: false, reason: "tenant", left: 0 };
    const left = limits.tenant - used;
    if (this.get(ik) >= limits.ipDaily) return { allowed: false, reason: "network", left };
    if (this.get(gk) >= limits.globalDaily) return { allowed: false, reason: "global", left };
    this.bump(tk, "");
    this.bump(ik, day);
    this.bump(gk, day);
    return { allowed: true, reason: null, left: left - 1 };
  }

  private bedrockNext = 0;

  /** Amazon Bedrock pacing across every visitor: returns how long the caller must wait before its model call, so calls
   *  start at least `minMs` apart (the hackathon account allows under 1 request per second). In memory on purpose:
   *  this one instance serialises all callers, and losing the slot on eviction only means one call goes out sooner. */
  bedrockSlot(minMs: number): number {
    const now = Date.now();
    const at = Math.max(now, this.bedrockNext);
    this.bedrockNext = at + minMs;
    return at - now;
  }

  /** Give a turn back when the model never answered (no credentials, API down). */
  refundTurn(tenant: string, ipHash: string): void {
    const day = taipeiDay();
    this.bump(`t:${tenant}`, "", -1);
    this.bump(`i:${ipHash}:${day}`, day, -1);
    this.bump(`g:${day}`, day, -1);
  }

  /** Tool calls over HTTP/MCP use no model; they are only rate-limited per IP per Taipei day. */
  toolCall(ipHash: string, dailyLimit: number): boolean {
    const day = taipeiDay();
    const k = `x:${ipHash}:${day}`;
    if (this.get(k) >= dailyLimit) return false;
    this.bump(k, day);
    return true;
  }

  /** Server TTS is billed per character: its own per-IP and global daily caps, on top of the tool-call cap. */
  ttsCall(ipHash: string, ipLimit: number, globalLimit: number): boolean {
    const day = taipeiDay();
    const ik = `s:${ipHash}:${day}`, gk = `sg:${day}`;
    if (this.get(ik) >= ipLimit || this.get(gk) >= globalLimit) return false;
    this.bump(ik, day);
    this.bump(gk, day);
    return true;
  }

  /** One anonymous check-up: at most `perBrowser` per visitor cookie (lifetime), `ipDaily` per network and
   *  `globalDaily` in all per Taipei day. A venue's Wi-Fi puts the whole room behind one IP, so the network cap is high. */
  checkup(tenant: string, ipHash: string, a: Answers, perBrowser: number, ipDaily: number, globalDaily: number):
    { ok: true; offers: Offer[] } | { ok: false; reason: "browser" | "network" | "global" } {
    const day = taipeiDay();
    this.purge(day);
    const tk = `ck:${tenant}`, ik = `ci:${ipHash}:${day}`, gk = `cg:${day}`;
    if (this.get(tk) >= perBrowser) return { ok: false, reason: "browser" };
    if (this.get(ik) >= ipDaily) return { ok: false, reason: "network" };
    if (this.get(gk) >= globalDaily) return { ok: false, reason: "global" };
    this.bump(tk, "");
    this.bump(ik, day);
    this.bump(gk, day);
    return { ok: true, ...saveCheckup(this.db, a, Math.floor(Date.now() / 1000)) };
  }

  checkupStats(sinceS: number): CheckupStats {
    return checkupStats(this.db, sinceS);
  }

  turnsLeft(tenant: string, limit: number): number {
    return Math.max(0, limit - this.get(`t:${tenant}`));
  }
}
