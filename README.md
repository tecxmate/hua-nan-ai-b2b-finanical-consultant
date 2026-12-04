# Banking Agent: a voice agent that can act, safely

Built for the NTU × 華南銀行 FinTech Hackathon on 2026-12-04 (Track 1 AI Banking Agents, with Track 2 Trust & Safety). It is live at **https://formosa-demo-bank.niko-tecx.workers.dev**.

Voice agents already listen and speak well; what banks lack is one that can **take action** without becoming the weakest link. Here every tool call passes an independent **Trust Gateway**: fixed rules, not the LLM. The AI acts as **經辦** (maker) and can never **放行** (approve). The customer approves in a separate channel, with a code bound to the amount and payee, and every decision is audited with a policy version.

All banks, people and companies are fictional; the demo bank code is 999. The rules follow real Taiwan practice, as documented in `docs/research/`.

## Two pages

- **`/` (customer app):** built for phones (full screen, safe areas, 44px targets, voice). On desktop it shows the app in a phone-width column next to a QR code.
- **`/console` (bank admin panel):** built for desktop and projectors. It shows KPIs, the cash-flow chart, a live Trust Gateway feed, 待放行交易 and the tables.
- **Join from a phone:** the console's QR code opens `/?join=<tenant>`. A judge scans it and chats on their phone with the bank shown on the projector, and every decision appears on the console live. The QR encoder is our own (`public/qr.js`), checked by decoding.

## How it runs

- **One Cloudflare Worker** (`src/index.ts`) serves the UI (`public/`), the HTTP API and a remote **MCP** endpoint.
- **`BankDO`**: a SQLite-backed Durable Object **per visitor**. Each judge gets a private bank, and Reset rebuilds only theirs.
- **`LimiterDO`**: the demo quota. It fails closed, with a per-visitor cap (40 turns), a per-IP daily cap (200) and a global daily cap (2,000). This is the pattern of `web/` Ask.
- **`src/domain/`**: the bank, the gateway, the SME AI CFO and the tools, written as pure TypeScript over a tiny `Db` interface. The same code runs in the DO and in Node tests.
- **Agent loop:** the Claude Messages API with tool use (`claude-opus-5-5`, effort `low`, server-side refusal fallbacks). It is our own loop, **not** Claude Managed Agents, so the gateway sits next to the data.

## The Taiwan rules it uses

| Demo behaviour | Real practice it follows |
|---|---|
| A payment to a 約定轉入帳號 is step-up, and the owner 放行s it | 安控基準 約定轉帳; corporate e-banking maker/checker |
| A new online 約定 payee takes effect T+2 business days | Bank practice (申辦日後次二日); the 安控基準 minimum is 次一日 |
| 非約定轉帳 within NT$50k per transaction, 100k per day, 200k per month needs 中信賴等級 verification; above that, manual review | 安控基準 non-registered transfer limits |
| A payment to a 警示帳戶 is blocked, with 退匯 and 165 guidance | 警示帳戶 rules; 165 flow |
| A registered payment over NT$500k goes to manual review | **Demo threshold**, framed under the 詐欺犯罪危害防制條例 abnormal-transaction rules |
| Cards offer 暫停使用 or 掛失停用, and disputes follow 爭議帳款 (特店 → 發卡行 → 剔退 → 仲裁) | 信用卡定型化契約 應記載事項 |
| 拒絕行銷 per channel, plus a 共同行銷 data-sharing switch | 個資法 §20; 金控法 §43 |
| 他行 data is shown only with live consent (1 year, revocable) | Open Banking phase 2 |

Sources and the [UNVERIFIED] marks are in `docs/research/`. Check any figure you say aloud.

## Develop

```bash
npm install
npm test                                              # Worker + MCP tests
node --experimental-strip-types test/domain.test.mjs  # 46 domain tests, no Cloudflare needed
npm run check                                         # tsc
cp .dev.vars.example .dev.vars && npm run dev         # local, http://localhost:8787
npx wrangler deploy                                   # see DEPLOY.md (secrets: ANTHROPIC_API_KEY, IP_SALT)
```

`DEPLOY.md` covers secrets, cost and routing through Tecxmate's LiteLLM ai-gateway. `CONTRACT.md` is the module contract the build was split on.

## Connect your own voice agent

Keep your speech-to-text and text-to-speech. Point any MCP-capable agent at the visitor's `…/mcp/<tenant>` link, which the console shows, or use `GET /api/tools` and `POST /api/tools/:name`. Every path goes through the same gateway and audit log.
