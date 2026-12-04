# Cloudflare port — build contract

Port of the working Python demo at `../bankdemo/` (read it: `bank.py`, `gateway.py`, `sme.py`, `runtime.py`, `agent.py`,
`app.py`, `mcp_server.py`, `tests/`, `README.md`). Behaviour must stay the same; tests must stay green in spirit.

Tecxmate pattern (from tecxmate/voicetecx `worker/`): a plain Cloudflare Worker, ES modules, no framework,
`wrangler` config, tests runnable with `node test/*.test.mjs` (no Cloudflare needed). We use TypeScript files
that Node 22 can run directly with `--experimental-strip-types` (so: NO enums, NO parameter properties, NO namespaces,
type-only imports must use `import type`, relative imports WITH the `.ts` extension; set `allowImportingTsExtensions`).

## Architecture

- **Worker** `src/index.ts`: routes, static assets (`public/`, binding `ASSETS`), per-visitor tenant cookie, quota, MCP.
- **Durable Object `BankDO`** (SQLite-backed, `new_sqlite_classes`): ONE fictional bank per tenant (= per visitor).
  Holds the domain DB (via `ctx.storage.sql`) and the chat histories. Reset = drop and reseed.
- **Durable Object `LimiterDO`**: one global instance; per-IP-hash daily counters + a global daily cost fuse.
- **Domain** `src/domain/*.ts`: pure TypeScript over a tiny `Db` interface, so the same code runs in the DO
  (adapter over `ctx.storage.sql.exec`) and in Node tests (adapter over `node:sqlite` `DatabaseSync`).

## Domain API (owner: domain sub-agent) — `src/domain/runtime.ts` exports exactly:

```ts
export type Row = Record<string, unknown>;
export interface Db {
  all(sql: string, ...params: unknown[]): Row[];
  run(sql: string, ...params: unknown[]): { lastId: number; changes: number };
}
export type Decision = { decision: "allow" | "step_up" | "review" | "block"; risk: "low" | "medium" | "high"; reasons: string[]; policy_version: string };
export type Approval = { approval_id: number; status: string; confirm_code: string; expires_at: string; summary: string; amount: number; payee: string };

export function resetAll(db: Db, now?: Date): void;               // drop+create+seed bank, gateway, sme (dates relative to `now`, Taipei)
export function execute(db: Db, sid: string, name: string, args: Record<string, unknown>, now?: Date):
  { output: unknown; gateway: Decision; approval: Approval | null };   // == runtime.execute in Python, incl. confirm-code stripping
export function sessionState(db: Db, sid: string): { verified: boolean; customer_id: string | null };
export function consoleSnapshot(db: Db): Record<string, unknown>;   // same keys as Python GET /api/console; approvals WITHOUT confirm_code
export function decideApproval(db: Db, id: number, approve: boolean, code: string | null, now?: Date): Record<string, unknown>;
export function pendingApprovals(db: Db): Row[];                    // includes confirm_code (customer app only)
export function cashflowForecast(db: Db, customerId: string, scenario: string): Record<string, unknown>;
export const TOOL_DEFS: { name: string; description: string; input_schema: Record<string, unknown> }[];  // all 24 tools, Anthropic format
export const SYSTEM_PROMPT: string;   // agent.py SYSTEM
export const VOICE_PROMPT: string;    // agent.py VOICE
export function toSpeech(text: string): string;
```
- Session state (verified, customer_id, failed_attempts, pending_otp, pending_customer) lives in a `sessions` table, NOT memory (DOs get evicted).
- Randomness: `crypto.getRandomValues` (works in Workers and Node). Time: pass `now`, default `new Date()`.
- Internal files are up to the domain agent (`bank.ts`, `gateway.ts`, `sme.ts`, `tools.ts`, …).

## Worker HTTP API (owner: worker sub-agent) — same as the Python app, so `public/index.html` keeps working

Tenant: cookie `fdb_t` (random 16 hex, set on first request, HttpOnly, SameSite=Lax, Secure, 30 days). All `/api/*` act on that tenant's BankDO.
- `POST /api/chat {sid, text, channel}` → `{reply, speak, calls[], verified, pending_approval?, quota:{left}}`
- `GET /api/console`, `POST /api/approve/:id {code}`, `POST /api/reject/:id`, `GET /api/forecast?scenario=`, `POST /api/reset`
- `GET /api/tools`, `POST /api/tools/:name {sid, args}` (no confirm code in the response)
- `GET /api/approvals/pending` (with codes — customer app)
- `GET /api/whoami` → `{tenant, mcp_url: "<origin>/mcp/<tenant>", turns_left}`
- **MCP**: `POST /mcp/:tenant` — stateless Streamable HTTP, JSON responses (no SSE needed): handle `initialize`,
  `notifications/initialized` (202, no body), `tools/list` (TOOL_DEFS + required `session_id`), `tools/call`,
  `ping`; JSON-RPC errors for the rest. Same gateway path. Lets a team's own voice agent act on the SAME bank a judge
  is watching in the console.
- Quota (copy the idea from alphatecx `web/` Ask: fail closed): per tenant `TENANT_TURN_LIMIT` (default 40) model turns;
  per IP-hash `IP_DAILY_LIMIT` (default 200) per Taipei day; global `GLOBAL_DAILY_LIMIT` (default 2000) per day.
  Tool calls over HTTP/MCP don't use the model and are not counted, but are rate-limited per IP (e.g. 600/day).
- Model call: `@anthropic-ai/sdk` (pin an exact version published ≥2 weeks ago), `client.beta.messages.create` with
  `model: env.AGENT_MODEL` (default `claude-opus-5-5`), `max_tokens: 16000`, `output_config: {effort: env.AGENT_EFFORT || "low"}`,
  `betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`. Append `resp.content` UNCHANGED to history
  (thinking blocks). Handle `stop_reason` "refusal". Max 12 tool rounds per turn. Secret `ANTHROPIC_API_KEY`; optional
  var `ANTHROPIC_BASE_URL` (to route through Tecxmate's LiteLLM ai-gateway later).
- No secrets in files. `wrangler.jsonc`: name `formosa-demo-bank`, compatibility_date `2026-11-01`,
  `nodejs_compat`, assets dir `public`, DO bindings + migrations, observability on.
