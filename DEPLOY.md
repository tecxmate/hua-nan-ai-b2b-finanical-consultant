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

## 5b. Amazon Bedrock instead of the Anthropic API (opt-in)

For the hackathon's AWS account. Off unless `AGENT_PROVIDER=bedrock`; the default path above is unchanged.

```bash
# .dev.vars (git-ignored), or `wrangler secret put` each one
AGENT_PROVIDER=bedrock
AWS_REGION=us-west-2
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_SESSION_TOKEN=...        # workshop keys are temporary: they stop working when the event ends
```

- **Client:** `AnthropicBedrock` from `@anthropic-ai/bedrock-sdk` (InvokeModel). The newer Mantle endpoint returned 404 for every model on the hackathon account.
- **Model:** `AGENT_MODEL` is mapped to the Bedrock id, so `claude-opus-5-5` becomes `us.anthropic.claude-opus-5-5`.
- **Pacing:** every Bedrock call takes a slot from `LimiterDO.bedrockSlot`, at least `BEDROCK_MIN_INTERVAL_MS` apart (default 1100). Across all visitors that stays under the account's 1 request per second rule. One chat turn can make several model calls, so busy turns wait.
- **Refusals:** server-side refusal fallbacks are not available on Bedrock, so a refusal ends the turn with the hand-off message.
- **Workshop keys:** don't put them on the public Cloudflare deployment. They are tied to the event and expire.

## 6. Connect a voice agent (MCP)

Staff: `GET /api/whoami` → `mcp_url` (`https://<host>/mcp/<tenant><mcp token>`, 48 hex characters). Point any MCP client
(Streamable HTTP) at it: stateless, JSON responses, no SSE. The token in the URL is the only credential and works
for MCP only. The voice agent acts on the **same** bank the visitor sees in the console. Every tool takes
`session_id` (one per call). Audio clips go to `<mcp_url>/audio?session_id=&role=customer|agent`.

## 7. Recordings, transcripts and staff review (v3/v4)

**Recording notice (demo).** The customer app asks before the first mic use: 「本服務將錄音並保存對話紀錄，以確保服務品質與交易安全（示範）」.
Clips (`POST /api/audio`, `POST /mcp/<tenant>/audio`; audio/webm, ogg, mp4 or wav, checked by type *and* magic bytes,
max 2,000,000 bytes because a Durable Object SQLite row caps at 2 MB) and the transcript (`_interactions`) live in that
visitor's BankDO. **Retention: kept until the tenant is reset** (Reset demo, or a `SCHEMA` bump in `src/bank-do.ts`),
never shared across tenants. Uploads count against `TOOL_IP_DAILY_LIMIT`. Fictional data only: do not record real customers.

**Evidence and lanes** are computed in `src/evidence.ts` with no LLM: amounts are normalised (2萬 = 兩萬 = 20,000 = NT$20000),
each key field is matched against what the customer said, and an item goes to the fast lane only when every gateway
check passes, every field has evidence, nothing disagrees and no risk flag is raised (first payment, ≥ 100k, age ≥ 65,
distress/scam words, the agent claiming "done" while pending).

**Optional LLM cross-check.** Set var `CHECKER_MODEL` (e.g. `claude-haiku-5-5`) to have each new change request or
approval checked once against the customer's lines. It is advisory (`llm_check` on the review item) and never changes
the lane. Off by default; when on, it adds one small model call per change request.

**Clerk-led mode.** `POST /api/sessions/<sid>/takeover` makes the AI a silent assistant for that session: read-only
tools only (writes are held back at execution), suggestions in `_suggestions`, the customer gets 「行員已接手，請稍候」
and polls `/api/messages` for the clerk's replies.

## 8. Permissions (three roles per demo bank)

**This is a demo, not real staff authentication.** Whoever opens the site first owns that bank as "staff". The
credentials stop one role from doing another role's job; they do not identify people.

Each bank (tenant) has three credentials, each `HMAC-SHA256(IP_SALT, "<role>:<tenant>")`. Nothing is stored.
Rotating `IP_SALT` invalidates every cookie, join link and MCP URL, and resets the per-IP counters.

| Role | Credential | May use |
|---|---|---|
| **staff** | cookie `fdb_t=s.<tenant>.<token>`, set on a first visit | everything |
| **customer** | cookie `fdb_t=c.<tenant>.<token>`, set only by the join link `/?join=<tenant><token>` (the QR) | `POST /api/chat`, `POST /api/audio`, `GET /api/approvals/pending`, `POST /api/approve/:id`, `POST /api/reject/:id`, `GET /api/messages`, `GET /api/whoami` (reduced) |
| **mcp** | the token inside `mcp_url` | MCP tool calls, `log_transcript` and audio upload. Never valid as a cookie. Cannot read approvals or confirm codes. |

- **Refusals:** anything else is a `403` that says "Staff only". A forged or old cookie is treated as a first visit, so it gets a new, empty bank. An old MCP URL without a token gets a `403`.
- **Joining:** joining from a browser that already holds a different cookie serves `public/join.html` first. The customer cookie is set only on `confirm=1`, or when the browser has no cookie. Joining always grants the customer role only, so staff who scan their own QR in the same browser become customer there.
- **MCP lines:** lines an MCP agent logs as `customer` are stored as `customer_reported`. They count as evidence but are marked `verified: false`, which forces the full review lane with the reason 「證據來自外部代理轉述」. A payment over MCP with nothing on record for its amount or payee is held for staff, the same as a said-vs-done mismatch.
- **Limits:**
  - JSON bodies are capped at 64 KB, MCP included.
  - String tool arguments are capped at 2,000 characters.
  - Audio is streamed with a byte counter and cut at 2,000,000 bytes.
  - IPv6 clients are counted per /64.
- **Per-IP count:** besides tool calls and uploads, every state-changing staff call counts against `TOOL_IP_DAILY_LIMIT`: send, takeover, release, act, reset, approve, reject and review.

## 9. Server text-to-speech (`POST /api/tts`)

`POST /api/tts {text, lang: "en"|"zh"}` returns `audio/mpeg` bytes. Any failure returns `503 {"error":"tts_unavailable"}`, and the UI stays silent.
- **Roles:** staff and customer. Each call counts against `TOOL_IP_DAILY_LIMIT`.
- **TTS caps:** 100 calls per IP per Taipei day (`TTS_IP_DAILY_LIMIT`) and 1000 per day in total (`TTS_DAILY_LIMIT`).
- **Text:** markdown is stripped with `toSpeech`, then the text is cut to 600 characters.

**Models (checked 2026-12-04).** `@cf/myshell-ai/melotts` was deprecated on 2026-11-20 and now fails with error 5028.
Workers AI has no Chinese text-to-speech model left.
- English uses `@cf/deepgram/aura-2-en` (speaker `luna`, mp3).
- Chinese answers 503 until a model is set in the `TTS_MODEL_ZH` var. Both model names are vars, so a new model can be switched in without a code change.

**Cost.** Workers AI bills per use: Aura-2 is listed at $0.03 per 1,000 characters (≈ 1.8¢ for a full 600-character reply; a
typical 150-character reply ≈ 0.5¢). The daily free Workers AI allocation (10,000 neurons/day) covers only a
few demo calls. The worst case per day is about 1000 × 600 characters ≈ US$18; lower `TTS_DAILY_LIMIT` to tighten it.

**Local dev.** The AI binding always runs on Cloudflare. Plain `wrangler dev --local` cannot reach it, so `/api/tts` answers 503 there.
To hear it locally, set `"remote": true` on the `ai` binding. That uses your account's Workers AI and is billed.

## Presenter access (kept out of the UI)

The sign-in looks like a real flow. For the demo, a URL parameter pre-fills the real form; the presenter still taps 取得驗證碼, then taps the SMS banner to fill in the code.

| URL | Customer | Sign-in |
|---|---|---|
| `/?as=sunrise` | 旭日食品貿易 (SME prospect, main story) | 企業: 統編 90070071 · 0922555777 · 1983-09-17 |
| `/?as=beichen` | 北辰精密科技 (興櫃 demo, external data) | 企業: 統編 90080088 · 0911666888 · 1975-02-20 |
| `/?as=formosa` | 福爾摩沙精密 / 王大明 (existing SME) | 企業: 統編 90040044 · 0933222111 · 1979-05-08 |
| `/?as=lin` | 林美玲 (retail) | 個人: 0912345678 · 1988-03-14 |

Nothing locks the presenter out. Failed sign-ins and wrong approval codes are flagged for staff (「多次驗證失敗」, 確認碼錯誤次數過多) and never block. The demo quotas live in `wrangler.jsonc` `vars`, so they can be changed without a code push: TENANT_TURN_LIMIT 400, IP_DAILY_LIMIT 2000, GLOBAL_DAILY_LIMIT 5000, TOOL_IP_DAILY_LIMIT 3000, TTS_IP_DAILY_LIMIT 500.
