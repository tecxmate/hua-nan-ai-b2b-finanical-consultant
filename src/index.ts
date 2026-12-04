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
//   POST /mcp/:tenant              MCP, stateless Streamable HTTP, JSON responses
//
// Tenant = one BankDO per visitor. Quotas live in the single LimiterDO and FAIL CLOSED: no IP_SALT or a limiter
// error refuses the model call rather than run unmetered.
import { BankDO, type ChatOut } from "./bank-do.ts";
import { LimiterDO, type Limits } from "./limiter-do.ts";
import { RateLimited, handleMcpBody, type ToolDef } from "./mcp.ts";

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
}

const COOKIE = "fdb_t";
const COOKIE_MAX_AGE = 30 * 24 * 3600;
const TENANT_RE = /^[0-9a-f]{16}$/;
const MAX_TEXT = 2000;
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
    // RPC stubs type `unknown` fields as never; the DO returns plain structured-clone data.
    const out = (await bank.chat(sid, text, channel)) as unknown as ChatOut;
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

  let m = path.match(/^\/api\/(approve|reject)\/(\d+)$/);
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
    const r = await bank.runTool(String(b.sid ?? "http-default"), m[1], args);
    return r ? json(r) : json({ detail: "unknown tool" }, 404);
  }

  return json({ detail: "Not Found" }, 404);
}

/** Per-IP daily cap on model-free tool calls. Fails closed like the chat quota. */
async function toolAllowed(req: Request, env: Env): Promise<boolean> {
  if (!env.IP_SALT) return false;
  return limiter(env).toolCall(await hashIp(clientIp(req), env.IP_SALT), toolLimit(env));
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
    return bank.runTool(sid, name, args);
  };
  const r = await handleMcpBody(await req.text(), tools as ToolDef[], exec);
  if (r.body === null) return new Response(null, { status: 202, headers: MCP_CORS });
  return json(r.body, r.status, MCP_CORS);
}
