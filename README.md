# Banking Agent: a voice agent that can act, safely

Built for the NTU × 華南銀行 FinTech Hackathon on 2026-12-04 (Track 1 AI Banking Agents, with Track 2 Trust & Safety). It is live at **https://bank.tecxmate.com**.

- **Demo, both sides on one screen (for the projector):** https://bank.tecxmate.com/demo
- **Customer app (phones):** https://bank.tecxmate.com
- **Bank console:** https://bank.tecxmate.com/console
- **Anonymous check-up (people in the room scan its QR on /demo):** https://bank.tecxmate.com/check. Five taps; only the option codes are stored (no name, company or IP). The SME sees advice; the bank side of /demo shows only the totals: how many, the grade mix and what the bank could offer.
- **建立測試客戶 / New test customer:** https://bank.tecxmate.com/new. Pick a company or a person and answer a few one-tap questions; the app opens signed in as that customer. The data is made up and kept only in the visitor's own demo bank; Restart demo wipes it.

The old address, https://formosa-demo-bank.niko-tecx.workers.dev, still works.

Voice agents already listen and speak well; what banks lack is one that can **take action** without becoming the weakest link. Here every tool call passes an independent **Trust Gateway**: fixed rules, not the LLM. The AI acts as **經辦** (maker) and can never **放行** (approve). The customer approves in a separate channel, with a code bound to the amount and payee, and every decision is audited with a policy version.

All banks, people and companies are fictional; the demo bank code is 999. The rules follow real Taiwan practice, as documented in `docs/research/`.

## Two pages

- **`/` (customer app):** built for phones (full screen, safe areas, 44px targets, voice). On desktop it shows the app in a phone-width column next to a QR code.
- **`/console` (bank admin panel):** built for desktop and projectors. It shows KPIs, the cash-flow chart, a live Trust Gateway feed, 待放行交易 and the tables.
- **Join from a phone:** the console's QR code opens `/?join=<tenant>`. A judge scans it and chats on their phone with the bank shown on the projector, and every decision appears on the console live. The QR encoder is our own (`public/qr.js`), checked by decoding.

## The AI recommends; staff accept (reliability by design)

- **Policy.** Reads run at once. Money the customer authorises needs the customer's own 放行. Account and service changes become **change requests** that a bank officer accepts. Protective actions (掛失 or 暫停) run at once and are confirmed afterwards.
- **Cheap to check.** Every field carries its **evidence**: the customer's exact quote and their audio clip. Code-run **checks** show as ✓ so the officer doesn't repeat them. A deterministic **said-vs-done** check holds any payment whose amount or payee differs from what the customer said (for example, said 2萬 but the AI did 200,000). The customer never sees the card until an officer corrects the request.
- **Lanes.** Cases go to the fast lane (one click) or to full review (with the reasons). Full review is triggered by a mismatch, missing evidence, a first payment, ≥100k, age ≥65, scam or distress words, or the agent contradicting the gateway. About 20% of auto-executed actions are QA-sampled.
- **Earned autonomy.** The correction rate per action type drives the autonomy tier (auto, one-click or human-led). The simulated pilot history is labelled 示範.
- **Clerk-led mode.** A clerk can take over a live session. The AI then only reads and suggests, and the clerk sends or executes through the same gateway.
- **Records.** Transcripts, audio (with a recording notice and consent), the audit log and gateway logs are kept per session. In the demo they are kept until the visitor resets.

## Retail and SME coverage

- **Retail:** 約定 and 非約定 transfers (fees, limits, 警示 block), the credit-card statement and payment (循環利息 note), 定存 解約 (八折) and 續存, 卡片掛失 (credit and debit), disputes, 拒絕行銷 and 共同行銷 consent, and 證券開戶 (KYC, 交割帳戶, e-sign, staff final approval; rules in `docs/research/tw-securities-opening.md`).
- **SME:** cash-flow advice from the AI financial consultant (consented multi-bank data, cash-flow forecast, collection reminders, supplier payments).
- **SME acquisition journey (the default demo):** a prospect that banks elsewhere (C007; presenter sign-in in DEPLOY.md, `/?as=sunrise`) gets a free AI business check-up on consented 他行 data: the day its cash goes negative, the gap, overdue receivables and the FX need. A service plan follows: FX 申報書 pre-filled, a 信保/週轉金 pre-check with a document checklist, online 法人開戶 and an RM hand-off. The customer e-signs and 放行s; 授信審核 and KYC are staff change requests. A case tracker shows on the phone (`GET /api/case?sid=`) and in the console. Code: `src/domain/journey.ts`.
- **Credit view (the agent mediates between the SME and the bank):** the same consented data feeds a transparent, deterministic scorecard (`src/domain/credit.ts`) with six factors: DSCR, leverage, receivables, revenue stability, 聯徵 history (seeded, staff only) and industry risk. Each factor shows its points and reason, and the total maps to a grade from A to E. Only staff see the bank view: grade, suggested limit, rate band (示範), post-lending alerts and a product match (信保即時保, 週轉金, 應收帳款承購). The SME sees the factors and how to improve them (`get_credit_factors`), never the grade or price. The consent wording names 「本行授信評估」 as a purpose.
- **External information, for one demo case:** C008 北辰精密科技 is fictional, 興櫃 ticker 9999 (`/?as=beichen`, see DEPLOY.md). `gather_external_profile` returns seeded data shaped like the TPEx/TWSE OpenAPI (prices, turnover, market cap), MOPS 公開資訊觀測站 (4 quarters, monthly revenue), 商工登記 open data and news signals to check. It also adds bank-side external factors to the scorecard. **In production this would call the real TWSE/TPEx OpenAPI and MOPS endpoints, which this repo's AlphaTecx harvester (`src/harvester/`) already ingests. Nothing is scraped.**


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
node --experimental-strip-types test/domain.test.mjs  # 86 domain tests, no Cloudflare needed
npm run check                                         # tsc
cp .dev.vars.example .dev.vars && npm run dev         # local, http://localhost:8787
npx wrangler deploy                                   # see DEPLOY.md (secrets: ANTHROPIC_API_KEY, IP_SALT)
```

`DEPLOY.md` covers secrets, cost and routing through Tecxmate's LiteLLM ai-gateway. `CONTRACT.md` is the module contract the build was split on.

## Connect your own voice agent

Keep your speech-to-text and text-to-speech. Point any MCP-capable agent at the visitor's `…/mcp/<tenant>` link, which the console shows, or use `GET /api/tools` and `POST /api/tools/:name`. Every path goes through the same gateway and audit log.
