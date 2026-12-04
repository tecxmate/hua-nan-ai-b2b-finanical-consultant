// Formosa Demo Bank — Cloudflare Worker. Plain fetch handler, no framework (Tecxmate pattern: voicetecx worker/).
//
//   GET  /                         public/index.html (sets the tenant cookie fdb_t)
//   POST /api/chat                 {sid, text, channel, audio_id?, lang?: "en"|"zh"} → {reply, speak, calls, verified, pending_approval, quota:{left}}
//   GET  /api/console              staff console snapshot (no confirm codes)
//   POST /api/approve/:id {code}   POST /api/reject/:id
//   GET  /api/forecast?scenario=   SME cash-flow forecast (C004)
//   POST /api/reset                drop and reseed this tenant's bank
//   GET  /api/tools                POST /api/tools/:name {sid, args}
//   GET  /api/approvals/pending    with confirm codes (the customer's app)
//   GET  /api/case?sid=            the SME case tracker for that conversation's verified customer
//   GET  /api/whoami               staff: {role, tenant, join_url, mcp_url, turns_left, bank}; customer: {role, turns_left}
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
//   POST /api/checkup {a:{ind,rev,prob,ar,fx}} → {offers}   anonymous check-up from /check (option codes only)
//   POST /api/custom-customer {kind, a} → {id, name, company, phone, birthday, tax_id}  a test customer from /new
//   GET  /api/checkup/stats?since= totals for the bank side of /demo (grades, problems, offers); staff only
//   POST /api/tts {text, lang}     audio/mpeg bytes (Workers AI); 503 {error:"tts_unavailable"} when it can't speak
//   POST /mcp/:tenant:token        MCP (16-hex tenant + 32-hex token, 48 hex), stateless Streamable HTTP, JSON responses (+ log_transcript tool)
//   POST /mcp/:tenant:token/audio?session_id=&role=   raw audio body → {audio_id}
//
// PERMISSIONS (demo, not real staff auth). One tenant = one BankDO, with three credentials, each
// HMAC-SHA256(IP_SALT, "<role>:<tenant>"):
//   staff    — cookie fdb_t=s.<tenant>.<token>; whoever opened the site first. Everything.
//   customer — cookie fdb_t=c.<tenant>.<token>, granted only by the join link /?join=<tenant><token>.
//              Chat, audio upload, approvals (pending/approve/reject), messages, reduced whoami.
//   mcp      — the token in the MCP URL. Tool calls, audio upload, log_transcript. Never valid as a cookie.
// Without IP_SALT nothing can be authenticated, so /api/* and /mcp/* fail closed (503).
// Quotas live in the single LimiterDO and also FAIL CLOSED.
import { BankDO, type ChatOut } from "./bank-do.ts";
import { LimiterDO, type Limits } from "./limiter-do.ts";
import { type Auth, MAX_ARG, type Role, customerMay, ipKey, tooLong } from "./auth.ts";
import * as auth from "./auth.ts";
import { toSpeech } from "./domain/runtime.ts";
import { parseAnswers } from "./domain/checkup.ts";
import { DEFAULT_TTS_MODEL_EN, TTS_MAX, decodeTtsAudio, ttsInput, ttsLang } from "./tts.ts";
import { FILE_MAX_BYTES, checkFile, cleanName } from "./domain/docs.ts";
import { AUDIO_MAX_BYTES, LOG_TRANSCRIPT, RateLimited, checkAudio, handleMcpBody, type ToolDef } from "./mcp.ts";

export { BankDO, LimiterDO };

export interface Env {
  ASSETS: Fetcher;
  BANK: DurableObjectNamespace<BankDO>;
  LIMITER: DurableObjectNamespace<LimiterDO>;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_BASE_URL?: string;
  /** "bedrock" sends the agent loop to Amazon Bedrock (AWS_* below); anything else uses the Anthropic API (default). */
  AGENT_PROVIDER?: string;
  AWS_REGION?: string;
  AWS_ACCESS_KEY_ID?: string;
  AWS_SECRET_ACCESS_KEY?: string;
  AWS_SESSION_TOKEN?: string;
  /** Minimum gap between Bedrock calls across all visitors (default 1100 ms, under 1 request per second). */
  BEDROCK_MIN_INTERVAL_MS?: string;
  AGENT_MODEL?: string;
  AGENT_EFFORT?: string;
  IP_SALT?: string;
  /** External agent access (MCP). Off unless exactly "true": no per-agent identity yet, so /mcp/* answers 404. */
  MCP_ENABLED?: string;
  TENANT_TURN_LIMIT?: string;
  IP_DAILY_LIMIT?: string;
  GLOBAL_DAILY_LIMIT?: string;
  TOOL_IP_DAILY_LIMIT?: string;
  /** Optional LLM cross-check of each change request/approval, e.g. "claude-haiku-5-5". Unset = off. */
  CHECKER_MODEL?: string;
  /** Per-request model timeout in ms (default 60000). */
  AGENT_TIMEOUT_MS?: string;
  /** Workers AI, for /api/tts. Optional: without it /api/tts answers 503 tts_unavailable and the UI stays silent. */
  AI?: Ai;
  /** TTS model per language. en defaults to @cf/deepgram/aura-2-en; zh has no Workers AI model now (unset → 503). */
  TTS_MODEL_EN?: string;
  TTS_MODEL_ZH?: string;
  /** TTS calls per IP hash per Taipei day (default 100) and in total per day (default 1000). */
  TTS_IP_DAILY_LIMIT?: string;
  TTS_DAILY_LIMIT?: string;
}

const COOKIE = "fdb_t";
const COOKIE_MAX_AGE = 30 * 24 * 3600;
const TENANT_RE = /^[0-9a-f]{16}$/;
const roleToken = (env: Env, role: Role, tenant: string) => auth.roleToken(env.IP_SALT ?? "", role, tenant);
const checkPair = (env: Env, role: Role, pair: string | null) => auth.checkPair(env.IP_SALT ?? "", role, pair);
/** Tools a customer may run from a structured form (POST /api/form/:tool). */
const FORM_TOOLS = new Set(["verify_identity", "confirm_otp", "start_business_checkup", "business_health_report", "create_service_plan",
  "get_service_plan", "get_credit_factors", "gather_external_profile", "start_corporate_account_opening", "precheck_sme_loan",
  "apply_sme_loan", "prepare_fx_remittance", "request_rm", "list_accounts", "get_transactions", "get_card_statement", "get_linked_accounts",
  "get_cashflow_forecast", "transfer_funds", "pay_card_bill"]);
const STAFF_ONLY = "此功能僅限行員 Staff only: this link grants the customer app (chat, approvals, messages) only.";
const MAX_TEXT = 2000;
const AUDIO_LIMIT = AUDIO_MAX_BYTES;
const LIMIT_REACHED = "試用額度已用完 Demo limit reached · 想問更多？告訴我們 official@tecxmate.com";

const int = (v: string | undefined, d: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : d;
};
const limitsOf = (env: Env): Limits => ({
  tenant: int(env.TENANT_TURN_LIMIT, 400),
  ipDaily: int(env.IP_DAILY_LIMIT, 2000),
  globalDaily: int(env.GLOBAL_DAILY_LIMIT, 5000),
});
const toolLimit = (env: Env) => int(env.TOOL_IP_DAILY_LIMIT, 3000);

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





/** Cookie value s.<tenant>.<token> (staff) or c.<tenant>.<token> (customer). An mcp token is never a cookie. */
async function readAuth(req: Request, env: Env): Promise<Auth | null> {
  const v = readCookie(req.headers.get("cookie"), COOKIE);
  const m = /^([sc])\.(.+)$/.exec(v ?? "");
  if (!m) return null;
  const role: Role = m[1] === "s" ? "staff" : "customer";
  const tenant = await checkPair(env, role, m[2]);
  return tenant ? { role, tenant } : null;
}

async function cookieFor(env: Env, a: Auth, secure: boolean): Promise<string> {
  return tenantCookie(`${a.role === "staff" ? "s" : "c"}.${a.tenant}.${await roleToken(env, a.role, a.tenant)}`, secure);
}



/** The small confirm page shown when a join link would replace a different bank cookie. */
function joinConfirmPage(joinUrl: string): Response {
  const esc = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>加入示範銀行</title><style>body{font-family:system-ui,sans-serif;max-width:420px;margin:15vh auto;padding:0 16px;color:#1f2937;background:#fff}
a{display:inline-block;margin:8px 8px 0 0;padding:10px 16px;border-radius:8px;text-decoration:none;border:1px solid #d1d5db;color:#1f2937}
a.go{background:#0f766e;color:#fff;border-color:#0f766e}@media(prefers-color-scheme:dark){body{background:#111;color:#e5e7eb}a{color:#e5e7eb;border-color:#374151}}</style></head>
<body><h1 style="font-size:20px">加入這個示範銀行？</h1><p>Join this demo bank as its customer? This browser will leave the bank it is using now.</p>
<a class="go" href="${esc(joinUrl)}">加入 Join</a><a href="/">取消 Cancel</a></body></html>`;
  return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

/**
 * Read a request body with a running byte count, aborting once it passes `limit` (L3): a client that lies about,
 * or omits, Content-Length still cannot make the Worker buffer more than the limit.
 */
async function readCapped(req: Request, limit: number): Promise<Uint8Array | null> {
  if (Number(req.headers.get("content-length") ?? 0) > limit) return null;
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > limit) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.byteLength;
  }
  return out;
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
  return ipKey(req.headers.get("cf-connecting-ip")?.trim() || "local");
}



const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });

const MCP_CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id",
};

const MAX_JSON = 64 * 1024; // every JSON body this API takes is small; anything bigger is refused unread (MCP too)

class TooLarge extends Error {}

async function readText(req: Request): Promise<string> {
  const bytes = await readCapped(req, MAX_JSON);
  if (!bytes) throw new TooLarge();
  return new TextDecoder().decode(bytes);
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await readText(req);
  try {
    const j = JSON.parse(text);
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
      const isApi = path.startsWith("/api/"), isMcp = path === "/mcp" || path.startsWith("/mcp/");
      if (isMcp && env.MCP_ENABLED !== "true") return new Response("Not found", { status: 404 });
      if ((isApi || isMcp) && !env.IP_SALT) {
        return json({ detail: "Demo is not configured (IP_SALT missing): nothing can be authenticated, so the API is off." }, 503);
      }

      // ---------- MCP: the mcp-role token is in the URL, never a cookie ----------
      if (isMcp) {
        if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: MCP_CORS });
        const mm = path.match(/^\/mcp\/([^/]+?)(\/audio)?\/?$/);
        const tenant = mm ? await checkPair(env, "mcp", mm[1]) : null;
        if (!tenant) return json({ error: "Unknown or old MCP URL. Staff: GET /api/whoami for this bank's mcp_url." }, 403, MCP_CORS);
        return mm![2] ? await mcpAudio(req, env, tenant, url) : await mcp(req, env, tenant);
      }

      const secure = url.protocol === "https:";
      const auth = env.IP_SALT ? await readAuth(req, env) : null;

      // ---------- join: /?join=<tenant>.<customer token> puts a phone on the bank the console is showing ----------
      const join = url.searchParams.get("join");
      if (join && !isApi) {
        const tenant = await checkPair(env, "customer", join);
        if (!tenant) return json({ error: "bad or expired join link" }, 400);
        // Joining replaces whatever bank this browser had: ask first, unless it is already this customer.
        const already = auth?.role === "customer" && auth.tenant === tenant;
        if (auth && !already && url.searchParams.get("confirm") !== "1") {
          // public/join.html reads ?join= from this same URL and re-submits it with confirm=1
          const page = await env.ASSETS.fetch(new Request(new URL("/join", url), { headers: req.headers }));
          if (page.ok) {
            return new Response(page.body, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
          }
          const u = new URL(url);
          u.searchParams.set("confirm", "1");
          return joinConfirmPage(u.pathname + u.search); // fallback if the asset is missing
        }
        url.searchParams.delete("join");
        url.searchParams.delete("confirm");
        return new Response(null, {
          status: 302,
          headers: { location: url.pathname + url.search, "set-cookie": await cookieFor(env, { role: "customer", tenant }, secure) },
        });
      }

      // ---------- cookie: a first visit owns a new bank (staff) ----------
      let who = auth;
      let setCookie: string | null = null;
      if (!who && env.IP_SALT) {
        who = { role: "staff", tenant: newTenant() };
        setCookie = await cookieFor(env, who, secure);
      }
      let res: Response;
      if (isApi) {
        if (!who) return json({ detail: "no session" }, 401);
        res = who.role === "customer" && !customerMay(req.method, path)
          ? json({ detail: STAFF_ONLY, role: who.role }, 403)
          : await api(req, env, url, who);
      } else if (path === "/pulse/rm") res = await env.ASSETS.fetch(new Request(new URL("/pulse-rm", url), req)); // PULSE RM portal
      else if (path === "/new") res = await env.ASSETS.fetch(new Request(new URL("/check", url), req)); // /new: the same page, test-customer mode
      else res = await env.ASSETS.fetch(req);
      if (!setCookie) return res;
      const out = new Response(res.body, res); // asset responses have immutable headers
      out.headers.append("set-cookie", setCookie);
      return out;
    } catch (e) {
      if (e instanceof TooLarge) return json({ detail: `body too large (max ${MAX_JSON} bytes)` }, 413);
      console.log("error", (e as Error)?.stack ?? e);
      return json({ error: "internal error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function api(req: Request, env: Env, url: URL, who: Auth): Promise<Response> {
  const { tenant } = who;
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
    // Optional per-turn reply language; anything else means "the customer's language" as before.
    const lang = b.lang === "en" || b.lang === "zh" ? b.lang : null;
    const out = (await bank.chat(sid, text, channel, audioId, lang, b.simple === true)) as unknown as ChatOut;
    let left = q.left;
    if (out.model_failed) {
      await limiter(env).refundTurn(tenant, ip);
      left += 1;
    }
    const { model_failed: _, ...body } = out;
    return json({ ...body, quota: { left } });
  }

  if (post && path === "/api/tts") {
    const b = await readJson(req);
    const text = toSpeech(String(b.text ?? "")).slice(0, TTS_MAX).trim();
    if (!text) return json({ detail: "text is required" }, 400);
    const lang = ttsLang(b.lang, text);
    const model = lang === "zh" ? env.TTS_MODEL_ZH : env.TTS_MODEL_EN || DEFAULT_TTS_MODEL_EN;
    if (!env.AI || !model) return json({ error: "tts_unavailable" }, 503); // checked before counting: costs nothing
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const ip = await hashIp(clientIp(req), env.IP_SALT ?? "");
    if (!(await limiter(env).ttsCall(ip, int(env.TTS_IP_DAILY_LIMIT, 500), int(env.TTS_DAILY_LIMIT, 1000)))) {
      return json({ detail: LIMIT_REACHED }, 429);
    }
    try {
      const out = await (env.AI as unknown as { run: (m: string, i: unknown) => Promise<unknown> }).run(model, ttsInput(model, text, lang));
      const audio = await decodeTtsAudio(out);
      if (!audio) throw new Error(`unexpected ${model} output: ${Object.prototype.toString.call(out)}`);
      return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store", "content-length": String(audio.byteLength) } });
    } catch (e) {
      console.log("tts_error", String((e as Error)?.message ?? e));
      return json({ error: "tts_unavailable" }, 503);
    }
  }

  if (post && path === "/api/checkup") {
    // The anonymous check-up (/check): option codes only. The SME gets the offers back, never the grade.
    const a = parseAnswers((await readJson(req)).a);
    if (!a) return json({ detail: "five answers are required" }, 400);
    const ip = await hashIp(clientIp(req), env.IP_SALT ?? "");
    const r = await limiter(env).checkup(tenant, ip, a, 5, 500, 5000);
    return r.ok ? json({ offers: r.offers }) : json({ detail: LIMIT_REACHED, reason: r.reason }, 429);
  }
  if (post && path === "/api/custom-customer") {
    // /new: a test customer from a few choices, in this visitor's own demo bank. Returns the sign-in details the app uses.
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const b = await readJson(req);
    const kind = b.kind === "personal" ? "personal" : b.kind === "business" ? "business" : null;
    if (!kind) return json({ detail: "kind must be business or personal" }, 400);
    const r = (await bank.createCustom(kind, b.a)) as Record<string, unknown>;
    if (r.error) return json({ detail: r.error === "TOO_MANY" ? "Too many test customers in this demo bank: restart the demo first." : "answers are incomplete", error: r.error }, r.error === "TOO_MANY" ? 429 : 400);
    return json(r);
  }
  if (req.method === "GET" && path === "/api/checkup/stats") {
    // Bank side (/demo): totals only. since = epoch seconds; 0 or missing = everything kept (30 days).
    const since = Number(url.searchParams.get("since") ?? 0);
    return json(await limiter(env).checkupStats(Number.isFinite(since) ? since : 0), 200, { "cache-control": "no-store" });
  }
  if (req.method === "GET" && path === "/api/console") return json(await bank.console());
  if (req.method === "GET" && path === "/api/pulse/acts") return json(await bank.pulseActs());
  if (post && path === "/api/pulse/act") {
    const b = await readJson(req);
    return json(await bank.pulseAct(String(b.cid ?? "").slice(0, 8), String(b.kind ?? "").slice(0, 16), String(b.note ?? "")));
  }
  if (req.method === "GET" && /^\/api\/pulse\/(rm|portfolio|twin|options)$/.test(path)) {
    const q = Object.fromEntries([...url.searchParams].map(([k, v]) => [k, v.slice(0, 64)]));
    try { return json(await bank.pulse(path.slice(11), q)); } catch (e) { return json({ error: "PULSE_FAILED", detail: String((e as Error)?.message ?? e).slice(0, 200) }); }
  }
  if (req.method === "GET" && path === "/api/forecast") return json(await bank.forecast(url.searchParams.get("scenario") || "base"));
  if (req.method === "GET" && path === "/api/tools") return json(await bank.tools());
  if (req.method === "GET" && path === "/api/approvals/pending") return json(await bank.pending(url.searchParams.get("customer_id")));
  const mf = post ? path.match(/^\/api\/form\/([a-z_]{1,64})$/) : null;
  if (mf) {
    // Structured forms in the customer workspace. Only these tools; the same execute() and Trust Gateway as chat.
    if (!FORM_TOOLS.has(mf[1])) return json({ detail: "tool not allowed from a form" }, 403);
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const b = await readJson(req);
    const sid = String(b.sid ?? "").slice(0, 64);
    const args = b.args && typeof b.args === "object" && !Array.isArray(b.args) ? (b.args as Record<string, unknown>) : {};
    if (!sid) return json({ detail: "sid is required" }, 400);
    if (tooLong(args)) return json({ detail: "argument too long" }, 400);
    const r = await bank.formTool(sid, mf[1], args);
    return r ? json(r) : json({ detail: "unknown tool" }, 404);
  }
  if (post && path === "/api/skip") {
    // Owner rule: no step may block the demo. A skipped step is advanced with the seeded demo data and logged 「示範略過」.
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const b = await readJson(req);
    const sid = String(b.sid ?? "").slice(0, 64);
    const step = String(b.step ?? "").slice(0, 32);
    if (!sid || !/^[a-z_]{1,32}$/.test(step)) return json({ detail: "sid and step are required" }, 400);
    const ref = Number.isInteger(Number(b.approval_id)) && Number(b.approval_id) > 0 ? Number(b.approval_id) : null;
    return json(await bank.skipStep(sid, step, ref));
  }
  if (req.method === "GET" && path === "/api/case") return json(await bank.caseFor(String(url.searchParams.get("sid") ?? "").slice(0, 64)));
  if (post && path === "/api/reset") {
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    return json(await bank.reset());
  }

  if (req.method === "GET" && path === "/api/whoami") {
    const turns_left = await limiter(env).turnsLeft(tenant, limitsOf(env).tenant);
    if (who.role !== "staff") return json({ role: who.role, turns_left });
    return json({
      role: "staff",
      tenant,
      join_url: `${url.origin}/?join=${tenant}${await roleToken(env, "customer", tenant)}`,
      ...(env.MCP_ENABLED === "true" ? { mcp_url: `${url.origin}/mcp/${tenant}${await roleToken(env, "mcp", tenant)}` } : {}),
      turns_left,
      bank: await bank.whoami(),
    });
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
    if (op === "suggestions") {
      return req.method === "GET" ? json(await bank.suggestions(sid)) : json({ detail: "Method Not Allowed" }, 405, { allow: "GET" });
    }
    if (!post) return json({ detail: "Method Not Allowed" }, 405, { allow: "POST" });
    const b = await readJson(req);
    // send/takeover/release/act all change state: counted against the per-IP cap (M5)
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    if (op === "takeover") return json(await bank.takeover(sid, String(b.clerk ?? "").trim().slice(0, 64) || "行員 A"));
    if (op === "release") return json(await bank.release(sid));
    if (op === "send") {
      const r = await bank.send(sid, String(b.text ?? ""), b.suggestion_id == null ? null : Number(b.suggestion_id));
      return json(r, "error" in r ? 400 : 200);
    }
    const edits = b.edits && typeof b.edits === "object" && !Array.isArray(b.edits) ? (b.edits as Record<string, unknown>) : null;
    const r = await bank.act(sid, Number(b.suggestion_id), Number(b.action_index ?? 0), edits);
    return json(r, r && typeof r === "object" && "error" in r && !("gateway" in r) ? 400 : 200);
  }

  // ---------- document reading (demo): raw body PDF/PNG/JPG ≤ 5 MB → stored in the tenant, read by the model ----------
  if (post && path === "/api/file") {
    const sid = String(url.searchParams.get("sid") ?? "").slice(0, 64);
    if (!sid) return json({ detail: "sid is required" }, 400);
    if (Number(req.headers.get("content-length") ?? "0") > FILE_MAX_BYTES) return json({ detail: `file too large (max ${FILE_MAX_BYTES} bytes)` }, 413);
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const bytes = await readCapped(req, FILE_MAX_BYTES);
    if (!bytes) return json({ detail: `file too large (max ${FILE_MAX_BYTES} bytes)` }, 413);
    const c = checkFile(bytes);
    if ("error" in c) return json({ detail: c.error }, c.status);
    return json(await bank.readFile(sid, cleanName(url.searchParams.get("name")), c.mime, bytes));
  }
  const mfile = path.match(/^\/api\/file\/(\d+)$/);
  if (req.method === "GET" && mfile) {
    const f = await bank.getFile(Number(mfile[1]));
    if (!f) return json({ detail: "Not Found" }, 404);
    return new Response(f.bytes, {
      headers: { "content-type": f.mime, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff",
        "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`, "content-security-policy": "sandbox" },
    });
  }

  // ---------- 5P readiness interview ----------
  if (req.method === "GET" && path === "/api/5p") {
    const sid = String(url.searchParams.get("sid") ?? "").slice(0, 64);
    if (!sid) return json({ detail: "sid is required" }, 400);
    return json(await bank.fivep(sid));
  }
  if (post && path === "/api/5p/answer") {
    const b = await readJson(req);
    const sid = String(b.sid ?? "").slice(0, 64);
    if (!sid) return json({ detail: "sid is required" }, 400);
    if (tooLong(b)) return json({ detail: `argument too long (max ${MAX_ARG} characters per string)` }, 400);
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const r = await bank.fivepAnswer(sid, b.key, b.value, b.doc_id ?? null);
    return json(r, "error" in r ? 400 : 200);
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
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const reviewer = String(b.reviewer ?? "").trim().slice(0, 64) || "行員 A";
    const note = b.note == null || b.note === "" ? null : String(b.note).slice(0, 1000);
    const edits = b.edits && typeof b.edits === "object" && !Array.isArray(b.edits) ? (b.edits as Record<string, unknown>) : null;
    const r = await bank.decideReview(Number(m[1]), b.accept, reviewer, note, edits);
    const err = r && typeof r === "object" && "error" in r ? String((r as { error: unknown }).error) : null;
    // EDIT_NOT_ALLOWED / EDIT_BLOCKED / BLOCKED_ON_REVIEW / already decided: the request is unchanged → 409
    return json(r, !err ? 200 : err === "unknown change request" ? 404 : 409);
  }

  m = path.match(/^\/api\/(approve|reject)\/(\d+)$/);
  if (post && m) {
    const id = Number(m[2]);
    const b = await readJson(req);
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    if (m[1] === "reject") return json(await bank.reject(id));
    return json(await bank.approve(id, b.code == null ? null : String(b.code)));
  }

  m = path.match(/^\/api\/tools\/([A-Za-z0-9_]+)$/);
  if (post && m) {
    const b = await readJson(req);
    if (!(await toolAllowed(req, env))) return json({ detail: LIMIT_REACHED }, 429);
    const args = b.args && typeof b.args === "object" && !Array.isArray(b.args) ? (b.args as Record<string, unknown>) : {};
    if (tooLong(args)) return json({ detail: `argument too long (max ${MAX_ARG} characters per string)` }, 400);
    const r = await bank.runTool(String(b.sid ?? "http-default"), m[1], args, "http");
    return r ? json(r) : json({ detail: "unknown tool" }, 404);
  }

  // A known path with the wrong method is 405, not 404, so a client bug is obvious.
  const known = ROUTES.find(([re]) => re.test(path));
  if (known) return json({ detail: "Method Not Allowed" }, 405, { allow: known[1] });
  return json({ detail: "Not Found" }, 404);
}

const ROUTES: [RegExp, string][] = [
  [/^\/api\/(chat|reset)$/, "POST"],
  [/^\/api\/(console|forecast|tools|approvals\/pending|whoami|interactions|review|review\/stats|sessions|messages)$/, "GET"],
  [/^\/api\/(audio|tts)$/, "POST"],
  [/^\/api\/5p$/, "GET"],
  [/^\/api\/file$/, "POST"],
  [/^\/api\/file\/\d+$/, "GET"],
  [/^\/api\/5p\/answer$/, "POST"],
  [/^\/api\/audio\/\d+$/, "GET"],
  [/^\/api\/(approve|reject|review)\/\d+$/, "POST"],
  [/^\/api\/tools\/[A-Za-z0-9_]+$/, "POST"],
];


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
  const bytes = await readCapped(req, AUDIO_LIMIT);
  if (!bytes) return json({ detail: `clip too large (max ${AUDIO_LIMIT} bytes)` }, 413, headers);
  const c = checkAudio(req.headers.get("content-type"), bytes);
  if ("error" in c) return json({ detail: c.error }, c.status, headers);
  const d = Number(duration);
  const durationMs = Number.isFinite(d) && d > 0 ? Math.round(d) : null;
  return json(await bank.putAudio(sid, c.mime, bytes.slice().buffer as ArrayBuffer, durationMs), 200, headers);
}

async function mcpAudio(req: Request, env: Env, tenant: string, url: URL): Promise<Response> {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { ...MCP_CORS, allow: "POST, OPTIONS" } });
  const sid = String(url.searchParams.get("session_id") ?? "").slice(0, 64);
  return uploadAudio(req, env, bankOf(env, tenant), sid, url.searchParams.get("role"), url.searchParams.get("duration_ms"), MCP_CORS);
}

async function mcp(req: Request, env: Env, tenant: string): Promise<Response> {
  // Stateless JSON-only server: no standalone SSE stream to GET, no session to DELETE.
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { ...MCP_CORS, allow: "POST, OPTIONS" } });
  const bank = bankOf(env, tenant);
  const { tools } = await bank.tools();
  const exec = async (sid: string, name: string, args: Record<string, unknown>) => {
    if (tooLong(args)) return { error: `argument too long (max ${MAX_ARG} characters per string)` };
    if (!(await toolAllowed(req, env))) throw new RateLimited(LIMIT_REACHED);
    if (name === LOG_TRANSCRIPT.name) return bank.logTranscript(sid, String(args.role ?? ""), String(args.text ?? ""), args.audio_id ?? null);
    return bank.runTool(sid, name, args, "mcp");
  };
  const capped = await readCapped(req, MAX_JSON);
  if (!capped) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: `body too large (max ${MAX_JSON} bytes)` } }, 413, MCP_CORS);
  const raw = new TextDecoder().decode(capped);
  const r = await handleMcpBody(raw, [...(tools as ToolDef[]), LOG_TRANSCRIPT], exec);
  if (r.body === null) return new Response(null, { status: 202, headers: MCP_CORS });
  return json(r.body, r.status, MCP_CORS);
}
