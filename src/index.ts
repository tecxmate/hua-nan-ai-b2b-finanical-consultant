// Formosa Demo Bank — Cloudflare Worker. Plain fetch handler, no framework (Tecxmate pattern: voicetecx worker/).
//
//   GET  /                         public/index.html (sets the tenant cookie fdb_t)
//   POST /api/chat                 {sid, text, channel} → {reply, speak, calls, verified, pending_approval, quota:{left}}
//   GET  /api/console              staff console snapshot (no confirm codes)
//   POST /api/approve/:id {code}   POST /api/reject/:id
//   GET  /api/forecast?scenario=   SME cash-flow forecast (C004)
//   POST /api/reset                drop and reseed this tenant's bank
//   GET  /api/tools                POST /api/tools/:name {sid, args}
//   GET  /api/approvals/pending    with confirm codes (the customer's app)
//   GET  /api/whoami               {tenant, mcp_url, turns_left}
//   POST /api/audio?sid=&role=     raw audio body (webm/ogg/mp4/wav, ≤2 MB) → {audio_id}; GET /api/audio/:id
//   GET  /api/interactions?sid=    transcript lines [{id, ts, role, text, channel, audio_id, meta}]
//   GET  /api/review?status=       {requests:[change request + transcript + logs:{audit, gateway}]}
//   POST /api/review/:id           {accept, reviewer, note?} → the domain's decision (also logged as role system)
//   GET  /api/review/stats         correctionStats (per action: decided, as-is/edited/rejected, autonomy tier)
//   clerk-led mode:
//   GET  /api/sessions             {sessions:[{sid, mode, clerk, customer_id, customer_name, verified, lines, last, unread}]}
//   POST /api/sessions/:sid/takeover {clerk}   POST /api/sessions/:sid/release
//   GET  /api/sessions/:sid/suggestions        {sid, mode, clerk, suggestions:[{id, ts, draft_reply, actions, status}]}
//   POST /api/sessions/:sid/send {text, suggestion_id?}        → {ok, interaction_id}
//   POST /api/sessions/:sid/act {suggestion_id, action_index, edits?} → {output, gateway, approval_id}
//   GET  /api/messages?sid=&after= {sid, mode, clerk, messages:[{id, ts, role:"clerk", text}]} (customer app poll)
//   POST /mcp/:tenant              MCP, stateless Streamable HTTP, JSON responses (+ log_transcript tool)
//   POST /mcp/:tenant/audio?session_id=&role=   raw audio body → {audio_id}
//
// Tenant = one BankDO per visitor. Quotas live in the single LimiterDO and FAIL CLOSED: no IP_SALT or a limiter
// error refuses the model call rather than run unmetered.
import { BankDO, type ChatOut } from "./bank-do.ts";
import { LimiterDO, type Limits } from "./limiter-do.ts";
import { AUDIO_MAX_BYTES, LOG_TRANSCRIPT, RateLimited, checkAudio, handleMcpBody, type ToolDef } from "./mcp.ts";

export { BankDO, LimiterDO };

export interface Env {
  ASSETS: Fetcher;
  BANK: DurableObjectNamespace<BankDO>;
  LIMITER: DurableObjectNamespace<LimiterDO>;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_BASE_URL?: string;
  AGENT_MODEL?: string;
  AGENT_EFFORT?: string;
  IP_SALT?: string;
  TENANT_TURN_LIMIT?: string;
  IP_DAILY_LIMIT?: string;
  GLOBAL_DAILY_LIMIT?: string;
  TOOL_IP_DAILY_LIMIT?: string;
  /** Optional LLM cross-check of each change request/approval, e.g. "claude-haiku-5-5". Unset = off. */
  CHECKER_MODEL?: string;
}

const COOKIE = "fdb_t";
const COOKIE_MAX_AGE = 30 * 24 * 3600;
const TENANT_RE = /^[0-9a-f]{16}$/;
const MAX_TEXT = 2000;
const AUDIO_LIMIT = AUDIO_MAX_BYTES;
const LIMIT_REACHED = "試用額度已用完 Demo limit reached · 想問更多？告訴我們 official@tecxmate.com";

const int = (v: string | undefined, d: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : d;
};
const limitsOf = (env: Env): Limits => ({
  tenant: int(env.TENANT_TURN_LIMIT, 40),
  ipDaily: int(env.IP_DAILY_LIMIT, 200),
  globalDaily: int(env.GLOBAL_DAILY_LIMIT, 2000),
});
const toolLimit = (env: Env) => int(env.TOOL_IP_DAILY_LIMIT, 600);

function newTenant(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(header: string | null, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

function tenantCookie(t: string, secure: boolean): string {
  return [`${COOKIE}=${t}`, "Path=/", `Max-Age=${COOKIE_MAX_AGE}`, "HttpOnly", "SameSite=Lax", ...(secure ? ["Secure"] : [])].join("; ");
}

/** Salted SHA-256 of the client IP; the raw address is never stored. */
async function hashIp(ip: string, salt: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`fdb-ip:${salt}:${ip}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

function clientIp(req: Request): string {
  // cf-connecting-ip is set (and overwritten) by Cloudflare. Local `wrangler dev` sets it too; "local" is a fallback.
  return req.headers.get("cf-connecting-ip")?.trim() || "local";
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });

const MCP_CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id",
};

async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const j = await req.json();
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const limiter = (env: Env) => env.LIMITER.get(env.LIMITER.idFromName("global"));
const bankOf = (env: Env, tenant: string) => env.BANK.get(env.BANK.idFromName(tenant));

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      // ---------- MCP: the tenant is in the URL (URL-as-secret), no cookie ----------
      const ma = path.match(/^\/mcp\/([^/]+)\/audio\/?$/);
      if (ma) return await mcpAudio(req, env, ma[1], url);
      const m = path.match(/^\/mcp\/([^/]+)\/?$/);
      if (m) return await mcp(req, env, m[1]);
      if (path.startsWith("/mcp")) return json({ error: "unknown tenant; GET /api/whoami for your MCP URL" }, 404);

      // ---------- join: /?join=<tenant> puts a phone on the bank the console is showing ----------
      const join = url.searchParams.get("join");
      if (join && !path.startsWith("/api/")) {
        if (!TENANT_RE.test(join)) return json({ error: "bad join link" }, 400);
        url.searchParams.delete("join");
        return new Response(null, {
          status: 302,
          headers: { location: url.pathname + url.search, "set-cookie": tenantCookie(join, url.protocol === "https:") },
        });
      }

      // ---------- tenant cookie ----------
      let tenant = readCookie(req.headers.get("cookie"), COOKIE);
      let setCookie: string | null = null;
      if (!tenant || !TENANT_RE.test(tenant)) {
        tenant = newTenant();
        setCookie = tenantCookie(tenant, url.protocol === "https:");
      }
      const res = path.startsWith("/api/") ? await api(req, env, url, tenant) : await env.ASSETS.fetch(req);
      if (!setCookie) return res;
      const out = new Response(res.body, res); // asset responses have immutable headers
      out.headers.append("set-cookie", setCookie);
      return out;
    } catch (e) {
      console.log("error", (e as Error)?.stack ?? e);
      return json({ error: "internal error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function api(req: Request, env: Env, url: URL, tenant: string): Promise<Response> {
  const path = url.pathname;
  const post = req.method === "POST";
  const bank = bankOf(env, tenant);

  if (post && path === "/api/chat") {
    const b = await readJson(req);
    const sid = String(b.sid ?? "").slice(0, 64);
    const text = String(b.text ?? "");
    const channel = b.channel === "voice" ? "voice" : "text";
    if (!sid || !text.trim()) return json({ detail: "sid and text are required" }, 400);
    if (text.length > MAX_TEXT) {
      const msg = `⚠️ 訊息太長 Message too long (max ${MAX_TEXT} characters).`;
      return json({ reply: msg, speak: msg, calls: [] }, 400);
    }
    // Fail closed: without a salt there is no per-IP cap, and without a cap the bill is open.
    if (!env.IP_SALT) {
      const msg = "⚠️ Demo quota is not configured (IP_SALT missing), so the model is switched off.";
      return json({ reply: msg, speak: msg, calls: [] }, 503);
    }
    const ip = await hashIp(clientIp(req), env.IP_SALT);
    const q = await limiter(env).chatTurn(tenant, ip, limitsOf(env));
    if (!q.allowed) {
      return json({ reply: LIMIT_REACHED, speak: LIMIT_REACHED, calls: [], quota: { left: q.left, reason: q.reason } }, 429);
    }
    const audioId = Number.isInteger(Number(b.audio_id)) && Number(b.audio_id) > 0 ? Number(b.audio_id) : null;
    // RPC stubs type `unknown` fields as never; the DO returns plain structured-clone data.
    const out = (await bank.chat(sid, text, channel, audioId)) as unknown as ChatOut;
    let left = q.left;
    if (out.model_failed) {
      await limiter(env).refundTurn(tenant, ip);
      left += 1;
    }
    const { model_failed: _, ...body } = out;
    return json({ ...body, quota: { left } });
  }

  if (req.method === "GET" && path === "/api/console") return json(await bank.console());
  if (req.method === "GET" && path === "/api/forecast") return json(await bank.forecast(url.searchParams.get("scenario") || "base"));
  if (req.method === "GET" && path === "/api/tools") return json(await bank.tools());
  if (req.method === "GET" && path === "/api/approvals/pending") return json(await bank.pending(url.searchParams.get("customer_id")));
  if (post && path === "/api/reset") return json(await bank.reset());

  if (req.method === "GET" && path === "/api/whoami") {
    const turns_left = await limiter(env).turnsLeft(tenant, limitsOf(env).tenant);
    return json({ tenant, mcp_url: `${url.origin}/mcp/${tenant}`, turns_left, bank: await bank.whoami() });
  }

  if (post && path === "/api/audio") {
    const sid = String(url.searchParams.get("sid") ?? "").slice(0, 64);
    return uploadAudio(req, env, bank, sid, url.searchParams.get("role"), url.searchParams.get("duration_ms"), {});
  }
  if (req.method === "GET" && path === "/api/interactions") return json(await bank.interactions(url.searchParams.get("sid")));
  if (req.method === "GET" && path === "/api/review") return json(await bank.review(url.searchParams.get("status")));
  if (req.method === "GET" && path === "/api/review/stats") return json(await bank.stats());
  if (req.method === "GET" && path === "/api/sessions") return json(await bank.sessions());
  if (req.method === "GET" && path === "/api/messages") {
    const sid = String(url.searchParams.get("sid") ?? "");
    if (!sid) return json({ detail: "sid is required" }, 400);
    return json(await bank.messages(sid, Number(url.searchParams.get("after") ?? 0) || 0));
  }

  const ms = path.match(/^\/api\/sessions\/([^/]{1,200})\/(takeover|release|suggestions|send|act)$/);
  if (ms) {
    let sid: string;
    try {
      sid = decodeURIComponent(ms[1]).slice(0, 64);
    } catch {
      return json({ detail: "bad sid" }, 400);
    }
    const op = ms[2];
    if (op === "suggestions" && req.method === "GET") return json(await bank.suggestions(sid));
    if (!post) return json({ detail: "Method Not Allowed" }, 405);
    const b = await readJson(req);
    if (op === "takeover") return json(await bank.takeover(sid, String(b.clerk ?? "").trim().slice(0, 64) || "行員 A"));
    if (op === "release") return json(await bank.release(sid));
    if (op === "send") {
      const r = await bank.send(sid, String(b.text ?? ""), b.suggestion_id == null ? null : Number(b.suggestion_id));
      return json(r, "error" in r ? 400 : 200);
    }
    // act: runs a write through execute(), so it counts like any other tool call
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const edits = b.edits && typeof b.edits === "object" && !Array.isArray(b.edits) ? (b.edits as Record<string, unknown>) : null;
    const r = await bank.act(sid, Number(b.suggestion_id), Number(b.action_index ?? 0), edits);
    return json(r, r && typeof r === "object" && "error" in r && !("gateway" in r) ? 400 : 200);
  }

  let m = path.match(/^\/api\/audio\/(\d+)$/);
  if (req.method === "GET" && m) {
    const clip = await bank.getAudio(Number(m[1]));
    if (!clip) return json({ detail: "Not Found" }, 404);
    return new Response(clip.bytes, {
      headers: { "content-type": clip.mime, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" },
    });
  }

  m = path.match(/^\/api\/review\/(\d+)$/);
  if (post && m) {
    const b = await readJson(req);
    if (typeof b.accept !== "boolean") return json({ detail: "accept (boolean) is required" }, 400);
    const reviewer = String(b.reviewer ?? "").trim().slice(0, 64) || "行員 A";
    const note = b.note == null || b.note === "" ? null : String(b.note).slice(0, 1000);
    const edits = b.edits && typeof b.edits === "object" && !Array.isArray(b.edits) ? (b.edits as Record<string, unknown>) : null;
    const r = await bank.decideReview(Number(m[1]), b.accept, reviewer, note, edits);
    return json(r, r && typeof r === "object" && "error" in r && (r as { error: unknown }).error === "unknown change request" ? 404 : 200);
  }

  m = path.match(/^\/api\/(approve|reject)\/(\d+)$/);
  if (post && m) {
    const id = Number(m[2]);
    if (m[1] === "reject") return json(await bank.reject(id));
    const b = await readJson(req);
    return json(await bank.approve(id, b.code == null ? null : String(b.code)));
  }

  m = path.match(/^\/api\/tools\/([A-Za-z0-9_]+)$/);
  if (post && m) {
    const b = await readJson(req);
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const args = b.args && typeof b.args === "object" && !Array.isArray(b.args) ? (b.args as Record<string, unknown>) : {};
    const r = await bank.runTool(String(b.sid ?? "http-default"), m[1], args, "http");
    return r ? json(r) : json({ detail: "unknown tool" }, 404);
  }

  return json({ detail: "Not Found" }, 404);
}

/** Per-IP daily cap on model-free tool calls. Fails closed like the chat quota. */
async function toolAllowed(req: Request, env: Env): Promise<boolean> {
  if (!env.IP_SALT) return false;
  return limiter(env).toolCall(await hashIp(clientIp(req), env.IP_SALT), toolLimit(env));
}

/**
 * Store one clip in the tenant's bank. Uploads count against the per-IP tool-call cap (they cost storage, not model).
 * The length header is checked before the body is read, so an oversized upload is refused without buffering it.
 */
async function uploadAudio(
  req: Request, env: Env, bank: DurableObjectStub<BankDO>, sid: string, role: string | null, duration: string | null,
  headers: Record<string, string>,
): Promise<Response> {
  if (!sid) return json({ detail: "sid is required" }, 400, headers);
  if (role !== "customer" && role !== "agent") return json({ detail: "role must be customer or agent" }, 400, headers);
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > AUDIO_LIMIT) return json({ detail: `clip too large (max ${AUDIO_LIMIT} bytes)` }, 413, headers);
  if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429, headers);
  const bytes = new Uint8Array(await req.arrayBuffer());
  const c = checkAudio(req.headers.get("content-type"), bytes);
  if ("error" in c) return json({ detail: c.error }, c.status, headers);
  const d = Number(duration);
  const durationMs = Number.isFinite(d) && d > 0 ? Math.round(d) : null;
  return json(await bank.putAudio(sid, c.mime, bytes.buffer as ArrayBuffer, durationMs), 200, headers);
}

async function mcpAudio(req: Request, env: Env, tenant: string, url: URL): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: MCP_CORS });
  if (!TENANT_RE.test(tenant)) return json({ error: "unknown tenant; GET /api/whoami for your MCP URL" }, 404, MCP_CORS);
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { ...MCP_CORS, allow: "POST, OPTIONS" } });
  const sid = String(url.searchParams.get("session_id") ?? "").slice(0, 64);
  return uploadAudio(req, env, bankOf(env, tenant), sid, url.searchParams.get("role"), url.searchParams.get("duration_ms"), MCP_CORS);
}

async function mcp(req: Request, env: Env, tenant: string): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: MCP_CORS });
  if (!TENANT_RE.test(tenant)) return json({ error: "unknown tenant; GET /api/whoami for your MCP URL" }, 404, MCP_CORS);
  // Stateless JSON-only server: no standalone SSE stream to GET, no session to DELETE.
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { ...MCP_CORS, allow: "POST, OPTIONS" } });
  const bank = bankOf(env, tenant);
  const { tools } = await bank.tools();
  const exec = async (sid: string, name: string, args: Record<string, unknown>) => {
    if (!(await toolAllowed(req, env))) throw new RateLimited(LIMIT_REACHED);
    if (name === LOG_TRANSCRIPT.name) return bank.logTranscript(sid, String(args.role ?? ""), String(args.text ?? ""), args.audio_id ?? null);
    return bank.runTool(sid, name, args, "mcp");
  };
  const r = await handleMcpBody(await req.text(), [...(tools as ToolDef[]), LOG_TRANSCRIPT], exec);
  if (r.body === null) return new Response(null, { status: 202, headers: MCP_CORS });
  return json(r.body, r.status, MCP_CORS);
}
