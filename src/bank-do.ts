// BankDO: ONE fictional bank per tenant (= per visitor). Holds the domain DB in its SQLite and each sid's chat
// history, and runs the Claude tool-use loop (a line-for-line port of ../bankdemo/agent.py Conversation.send).
// Methods are called over Durable Object RPC from src/index.ts.
import { DurableObject } from "cloudflare:workers";
import Anthropic from "@anthropic-ai/sdk";
import type { Env } from "./index.ts";
import {
  type Db,
  SYSTEM_PROMPT,
  TOOL_DEFS,
  VOICE_PROMPT,
  cashflowForecast,
  consoleSnapshot,
  decideApproval,
  execute,
  pendingApprovals,
  resetAll,
  sessionState,
  toSpeech,
} from "./domain/runtime.ts";

const MAX_ROUNDS = 12; // tool-call rounds per turn, as agent.py
const NO_CREDS = "⚠️ No valid Anthropic credentials. Set ANTHROPIC_API_KEY and restart.";
const NET_ERR = "⚠️ Network error reaching the model. Check the Wi-Fi and try again.";
const REFUSAL = "抱歉，這個問題我無法處理，已為您轉接專人。 Sorry, I can't help with that; a human agent will follow up.";
const TOO_MANY = "Sorry, that took too many steps. A human agent will follow up.";
const SME_CUSTOMER = "C004"; // app.py forecast(): the demo's SME customer

type Msg = { role: "user" | "assistant"; content: unknown };
type Call = { tool: string; input: Record<string, unknown>; output: unknown; gateway: unknown };
export type ChatOut = {
  reply: string;
  speak: string;
  calls: Call[];
  pending_approval?: unknown;
  verified?: boolean;
  /** true when the model never answered (credentials, network, API error): the caller refunds the turn. */
  model_failed?: boolean;
};

const SCHEMA = "tw-2026.12.04-2";

export class BankDO extends DurableObject<Env> {
  sql: SqlStorage;
  db: Db;
  locks = new Map<string, Promise<unknown>>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    this.sql = sql;
    this.db = {
      all: (q, ...p) => [...sql.exec(q, ...p)] as Record<string, unknown>[],
      run: (q, ...p) => {
        const c = sql.exec(q, ...p);
        const changes = c.rowsWritten;
        const id = sql.exec("SELECT last_insert_rowid() AS id").one().id;
        return { lastId: Number(id), changes };
      },
    };
    ctx.blockConcurrencyWhile(async () => this.init());
  }

  private init(): void {
    // Underscore names: the domain owns every other table and resetAll drops/recreates only its own.
    this.sql.exec("CREATE TABLE IF NOT EXISTS _meta (k TEXT PRIMARY KEY, v TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS _chat (sid TEXT PRIMARY KEY, messages TEXT NOT NULL)");
    // Bump SCHEMA when the domain's tables change: existing visitors' banks are rebuilt on next use.
    const v = [...this.sql.exec<{ v: string }>("SELECT v FROM _meta WHERE k = 'schema'")];
    if (!v.length || v[0].v !== SCHEMA) this.reseed();
  }

  private reseed(): void {
    resetAll(this.db);
    this.sql.exec("DELETE FROM _chat");
    this.sql.exec("INSERT OR REPLACE INTO _meta (k, v) VALUES ('seeded_at', ?)", new Date().toISOString());
    this.sql.exec("INSERT OR REPLACE INTO _meta (k, v) VALUES ('schema', ?)", SCHEMA);
  }

  private load(sid: string): Msg[] {
    const r = [...this.sql.exec<{ messages: string }>("SELECT messages FROM _chat WHERE sid = ?", sid)];
    return r.length ? (JSON.parse(r[0].messages) as Msg[]) : [];
  }

  private save(sid: string, messages: Msg[]): void {
    this.sql.exec("INSERT OR REPLACE INTO _chat (sid, messages) VALUES (?, ?)", sid, JSON.stringify(messages));
  }

  /** One turn at a time per sid: the loop awaits the model, and two interleaved turns would corrupt the history. */
  private serial<T>(sid: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(sid) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.locks.set(sid, next.catch(() => undefined));
    return next;
  }

  // ---------------- RPC ----------------

  async chat(sid: string, text: string, channel = "text"): Promise<ChatOut> {
    return this.serial(sid, () => this.turn(sid, text, channel));
  }

  private async turn(sid: string, text: string, channel: string): Promise<ChatOut> {
    const fail = (reply: string): ChatOut => ({ reply, speak: reply, calls: [], model_failed: true });
    if (!this.env.ANTHROPIC_API_KEY) return fail(NO_CREDS);
    const client = new Anthropic({ apiKey: this.env.ANTHROPIC_API_KEY, baseURL: this.env.ANTHROPIC_BASE_URL || undefined });
    // Worked on a copy and saved only when the turn ends cleanly, so a failed model call leaves no dangling
    // user message or unanswered tool_use in the history.
    const messages = this.load(sid);
    messages.push({ role: "user", content: text });
    const calls: Call[] = [];
    let pending: unknown = null;
    const system = SYSTEM_PROMPT + (channel === "voice" ? VOICE_PROMPT : "");
    const done = (reply: string, speak: string): ChatOut => {
      this.save(sid, messages);
      return { reply, speak, calls, pending_approval: pending, verified: sessionState(this.db, sid).verified };
    };
    try {
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const resp = await client.beta.messages.create({
          model: this.env.AGENT_MODEL || "claude-opus-5-5",
          max_tokens: 16000,
          system,
          tools: TOOL_DEFS as unknown as Anthropic.Beta.BetaTool[],
          messages: messages as Anthropic.Beta.BetaMessageParam[],
          output_config: { effort: (this.env.AGENT_EFFORT || "low") as "low" },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        } as Anthropic.Beta.MessageCreateParamsNonStreaming);
        // Pass content back unchanged (thinking blocks included).
        messages.push({ role: "assistant", content: resp.content });
        if (resp.stop_reason === "refusal") return done(REFUSAL, REFUSAL);
        if (resp.stop_reason !== "tool_use") {
          const reply = resp.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
          return done(reply, toSpeech(reply));
        }
        const results: Record<string, unknown>[] = [];
        for (const b of resp.content) {
          if (b.type !== "tool_use") continue;
          const input = { ...((b.input as Record<string, unknown>) ?? {}) };
          const r = execute(this.db, sid, b.name, input);
          const out = r.output;
          calls.push({ tool: b.name, input, output: out, gateway: r.gateway });
          if (r.approval) pending = r.approval;
          const isErr = !!out && typeof out === "object" && !Array.isArray(out) && "error" in out;
          results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out), ...(isErr ? { is_error: true } : {}) });
        }
        messages.push({ role: "user", content: results });
      }
      return done(TOO_MANY, TOO_MANY);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) return fail(NO_CREDS);
      if (e instanceof Anthropic.APIConnectionError) return fail(NET_ERR);
      if (e instanceof Anthropic.APIError) {
        const msg = `⚠️ Model API error ${e.status}: ${e.message}`;
        return fail(msg);
      }
      throw e;
    }
  }

  console(): Record<string, unknown> {
    return consoleSnapshot(this.db);
  }

  approve(id: number, code: string | null): Record<string, unknown> {
    return decideApproval(this.db, id, true, code);
  }

  reject(id: number): Record<string, unknown> {
    return decideApproval(this.db, id, false, null);
  }

  forecast(scenario = "base"): Record<string, unknown> {
    return cashflowForecast(this.db, SME_CUSTOMER, scenario);
  }

  reset(): { ok: true } {
    this.reseed();
    this.locks.clear();
    return { ok: true };
  }

  tools(): { tools: typeof TOOL_DEFS; usage: string } {
    return {
      tools: TOOL_DEFS,
      usage:
        "POST /api/tools/{name} with {sid, args}. Same sid = same verified session. " +
        "Every call passes the Trust Gateway; payment approvals arrive in the customer's app, not in the response.",
    };
  }

  /** Same shape as app.py run_tool / mcp_server.py call_tool: the confirm code never leaves via this path. */
  runTool(sid: string, name: string, args: Record<string, unknown>): { output: unknown; gateway: unknown; approval_id: number | null } | null {
    if (!TOOL_DEFS.some((t) => t.name === name)) return null;
    const r = execute(this.db, sid, name, { ...(args ?? {}) });
    return { output: r.output, gateway: r.gateway, approval_id: r.approval?.approval_id ?? null };
  }

  pending(customerId: string | null = null): { approvals: Record<string, unknown>[] } {
    // The domain's optional customerId filter goes beyond CONTRACT.md; this works with or without it.
    const rows = (pendingApprovals as (db: Db, c?: string | null) => Record<string, unknown>[])(this.db, customerId);
    return { approvals: customerId ? rows.filter((r) => !("customer_id" in r) || r.customer_id === customerId) : rows };
  }

  whoami(): { seeded_at: string | null; chats: number } {
    const s = [...this.sql.exec<{ v: string }>("SELECT v FROM _meta WHERE k = 'seeded_at'")];
    const n = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM _chat").one().n;
    return { seeded_at: s.length ? s[0].v : null, chats: Number(n) };
  }
}
