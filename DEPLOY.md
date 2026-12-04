# Deploying Formosa Demo Bank (Cloudflare Worker)

One Worker (`src/index.ts`) + two SQLite-backed Durable Objects:

- `BankDO`: one fictional bank per visitor (tenant cookie `fdb_t`), plus that visitor's chat histories and the Claude tool loop.
- `LimiterDO`: one global instance holding every quota counter.

No D1, KV or R2. The DO migration (`new_sqlite_classes`) is in `wrangler.jsonc` and runs with the first deploy.

## 1. Secrets (once)

```bash
npm install
npx wrangler login                      # or CLOUDFLARE_API_TOKEN in the environment
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put IP_SALT          # any long random string, e.g. `openssl rand -hex 32`
npx wrangler deploy
```

`IP_SALT` is **required**: the chat fails closed (503, "quota is not configured") without it, and model-free tool calls
over `/api/tools/*` and MCP are refused too. That is deliberate: no salt means no per-IP cap, and no cap means an open bill.
Changing the salt later resets every per-IP counter (harmless).

Without `ANTHROPIC_API_KEY` the site still works (console, forecast, tools, MCP); the chat answers
"⚠️ No valid Anthropic credentials" and the turn is refunded.

## 2. Run locally

```bash
cp .dev.vars.example .dev.vars           # fill in ANTHROPIC_API_KEY and IP_SALT
npm run dev                              # wrangler dev --local --port 8787 → http://localhost:8787 (Chrome for the mic)
npm test                                 # MCP JSON-RPC tests, plain Node, no Cloudflare
npm run check                            # tsc --noEmit
npx wrangler deploy --dry-run --outdir .dry   # bundles without deploying
```

Local DO state lives in `.wrangler/state`; delete it for a clean slate. Wrangler must be ≥ 4.16x for
`compatibility_date: 2026-11-01` (pinned: 4.165.0).

## 3. Quotas (all in `wrangler.jsonc` `vars`, override with `wrangler secret put` or the dashboard)

| Var | Default | What |
|---|---|---|
| `TENANT_TURN_LIMIT` | 40 | chat turns (`POST /api/chat`) per visitor, lifetime of the cookie (30 days). Reset demo does **not** refund. |
| `IP_DAILY_LIMIT` | 200 | chat turns per salted IP hash per Taipei calendar day (CGNAT-friendly) |
| `GLOBAL_DAILY_LIMIT` | 2000 | chat turns per Taipei day across everyone: the cost fuse |
| `TOOL_IP_DAILY_LIMIT` | 600 | model-free tool calls (`/api/tools/*`, MCP `tools/call`) per IP hash per day |

Order is tenant → IP → global; a refused request counts nothing. A turn whose model call failed (no key, network,
API error) is refunded. Over the limit, `/api/chat` returns **429** with
`試用額度已用完 Demo limit reached · 想問更多？告訴我們 official@tecxmate.com`. A limiter error is a 500, never an unmetered call.
The raw IP is never stored, only `sha256("fdb-ip:" + IP_SALT + ":" + ip)`.

## 4. Cost

- **Workers Free** is enough for a demo day: 100k requests/day, and SQLite-backed Durable Objects are available on Free
  (with daily request/duration and 5 GB storage caps). The console polls every 3 s per open tab, ≈1,200 requests/hour/tab;
  each poll is one Worker request + one DO request. A room of 30 open tabs for 2 h ≈ 72k, so near the Free ceiling — move
  to **Workers Paid** ($5/month: 10M requests, generous DO allowance) if the demo is shown widely.
- **Anthropic spend is bounded by the quotas**: at most `GLOBAL_DAILY_LIMIT` turns/day, each at most 12 model rounds
  (`max_tokens` 16000, `effort` low). Typical turns are 1–3 rounds. Lower `GLOBAL_DAILY_LIMIT` to tighten the fuse.
  Chat history per sid grows for the visitor's session; the 40-turn cap bounds it.
- Set a spend limit on the Anthropic workspace whose key you use, as a second fuse.

## 5. Routing through Tecxmate's LiteLLM ai-gateway

Set `ANTHROPIC_BASE_URL` to the gateway's Anthropic-compatible base (no trailing `/v1`; the SDK appends `/v1/messages`)
and put the gateway's virtual key in `ANTHROPIC_API_KEY`:

```bash
npx wrangler secret put ANTHROPIC_API_KEY     # the LiteLLM virtual key
# wrangler.jsonc vars: "ANTHROPIC_BASE_URL": "https://<gateway-host>"
```

The request uses `client.beta.messages.create` with the `server-side-fallback-2026-07-01` beta and `fallbacks: "default"`;
the gateway must pass `anthropic-beta` headers and the `output_config` / `fallbacks` fields through unchanged.
`AGENT_MODEL` must be a model name the gateway routes.

## 6. Connect a voice agent (MCP)

`GET /api/whoami` → `{tenant, mcp_url, turns_left}`. Point any MCP client (Streamable HTTP) at `mcp_url`
(`https://<host>/mcp/<tenant>`): stateless, JSON responses, no SSE. The tenant in the URL is the only credential, so the
voice agent acts on the **same** bank the visitor sees in the console. Every tool takes `session_id` (one per call).
