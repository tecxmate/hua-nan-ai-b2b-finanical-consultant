---
title: Banking Agent — one complete SME acquisition journey is the default demo
type: decision
slug: 2026-12-04-banking-agent-sme-journey
date: 2026-12-04
attributed_to: [niko, claude-agent]
belongs_to: [niko]
source: chat
status: active
tags: [hackathon, banking, sme, open-banking, trust-gateway, credit, kyc, fx]
related: [2026-12-04-banking-agent-hackathon]
---

## Summary

On demo day [niko] set the priority: **the SME workflow is the only thing that matters**. So the default demo is now one
end-to-end acquisition journey for a company that is *not yet a customer*. The prospect is C007 旭日食品貿易, which banks at
他行. It must pay a Japanese supplier ¥3,000,000 and its cash is tight. Code: `banking-agent/src/domain/journey.ts`.

## Decisions

- **The hook is a free AI business check-up, gated on consent.** The check-up reads 他行 data only after the owner says
  yes. Consent is recorded through the existing Open Banking mock (`other_bank_a`, 90 days, revocable). The forecast is
  deterministic code over invoices, the supplier FX invoice at the board 即期賣出 rate, and recurring payroll and rent. It
  returns the day cash goes negative (day 28, the FX payment), the largest gap (NT$461,300), the overdue AR and the FX need.
- **The check-up consent is captured in the conversation, not sent to staff review.** `grant_consent` stays
  staff-reviewed. The check-up consent is different: it is the owner's own act, read-only and bound to one purpose,
  which follows the Open Banking pattern. Revoking it still uses `revoke_consent`.
- **The service plan is derived, not stored.** The step statuses (a cash gap, b FX, c 信保/週轉金, d 法人開戶, e RM) are
  recomputed on every read from the stored state, the live approval cards and the change-request outcomes. A rejected
  e-sign or a declined credit request therefore shows truthfully, without a hook in the review code. The next action
  follows the work order a → d → c → b → e, because the FX debit needs the new corporate account.
- **The roles are unchanged.** The customer e-signs account opening and the loan application with the existing
  交易確認 card. The FX remittance is a 放行 card, scheduled for the due date. Loan approval and KYC are staff change
  requests (`授信審核 · 專員`, `法人開戶 KYC 覆核 · 專員`) that run through `INTERNAL_EXECUTORS`. No tool can approve them.
- **Specifics we could not confirm are labelled 示範.** These are 性質別 code 190, the 即時保 ≤ NT$1M route, the
  中小企業 test and the US$50M annual 結匯 note.

## Gotchas

- `gateway.snapshot` used `JSON.parse` on `gateway_log.params`, but `pyDumps` writes `NaN`. A garbage-argument call in
  the last 40 log rows therefore crashed `/api/console`. Adding tools surfaced it in the sweep test, and the snapshot now
  falls back to the raw text.
- The UI lives in its own files (`public/sme.js`, `public/sme.css`) because another agent was editing `public/` at
  the same time. The i18n keys are merged into `common.js`'s `I18N` at load time.

## Update (same day): data sources, health report, template cards

- **[niko]: read the books, never keep them.** We do not build bookkeeping. The check-up takes ONE consent, 「中小企業融資服務平台 資料查詢授權（示範）」, which covers 401, e-invoices, the top-20 counterparties, 勞保 and utilities. 他行 data comes separately through Open Banking. Every number carries a source key (`SRC` in `journey.ts`). JCIC is staff-only and never read by the AI.
- **`business_health_report` computes all six rows in code:** financial summary, DSCR and affordable loan, VAT and 營所稅 (20%, 估算 示範), runway, the industry benchmark and a valuation band. The loan pre-check suggests the lowest of three amounts: the gap-based amount, the DSCR ≥ 1.25 affordable amount and the 即時保 cap.
- **FX uses purpose code 70A** (import where the payer clears customs), with the 申報辦法 thresholds (§2 NT$500k, §5 US$1M, §4/§6 US$50M) and fees of 0.05% (NT$100–800) plus NT$300 cable (示範).
- **The officer edits the AI-drafted 徵信摘要.** `INTERNAL_EDITABLE` lets the credit officer correct `credit_memo` and `amount` on `sme_credit_review`. That maps Hua Nan's 「智慧授信」 direction onto our review queue.
- **There are 7 fixed template cards, and code chooses them** from the tool that ran (`src/domain/cards.ts`; one renderer each in `public/cards.js`). They are stored with the tool line, so the console timeline shows the same card. The model never picks or draws a card. `service_plan` doubles as the case tracker.

## Update: the agent mediates between the SME and the bank (credit view, external data)

- **[niko]: one consent, one purpose, stated plainly.** The data serves the SME (diagnosis) and the bank (credit). The consent purpose reads 「免費企業財務健檢（現金流預測）及本行授信評估」. No use is hidden.
- **A transparent scorecard** (`credit.ts`, deterministic): DSCR (pro forma with the requested loan) /25, leverage /15, receivables quality /20, revenue stability (CV of the 401 periods) /15, 聯徵 /15 (seeded, staff only) and industry risk /10. External factors are added only when public data exists: liquidity, momentum and disclosure, /5 each. The score is normalised to 100 and mapped to a grade: A ≥85, B ≥72, C ≥60, D ≥45, otherwise E. There are no protected or irrelevant attributes.
- **Who sees what.** The SME sees factors and improvement hints (`get_credit_factors`, card `credit_view` variant `sme`). The bank sees the grade, suggested limit (affordable × grade factor), rate band (示範), alerts and the product match, only via `/api/console` and the review item. A test pins that no customer/MCP tool output, card or `/api/case` carries a grade, score, limit or rate band. `/api/case` was added to the customer route allow-list (the phone tracker would otherwise 403 for QR-joined customers).
- **External data, one demo case only:** C008 北辰精密 (fictional, 興櫃 9999). The data is seeded but shaped like TPEx OpenAPI, MOPS and 商工登記. Production would call the real APIs, which the AlphaTecx harvester already ingests; nothing is scraped.

## Update: structured workspace beside the chat ([niko]: "structured data in structured forms")

- The customer app splits into a **workspace** (left on desktop, the 工作區 tab on phones) and the **assistant** chat. The workspace holds the sign-in persona cards (demo phone and birthday shown), the consent form, the dashboard and the service plan, with step forms for 法人開戶, the loan and the FX payment. The AI pre-fills the step forms; the customer edits and submits them.
- **`POST /api/form/:tool`** (customer role; allow-listed tools; per-IP tool limit) runs the same `execute()` and Trust Gateway as the chat and is logged as role `customer_form`. The customer's own fields skip the said-vs-done hold. A session note tells the model what happened on its next turn.
- **Persona tap is a visibly labelled demo shortcut** (「示範：已模擬完成身分驗證與資料授權」). It still creates a real, revocable consent record. The demo SMS code is shown on the customer's screen and is never given to the model.

## Update: framing, the "Hua Nan AI Financial Consultant"

- **[niko] (owner decision, relayed by the lead session):** the agent is the **「華南 AI 財務顧問」/ "Hua Nan AI Financial Consultant"**. It is not an "AI CFO" or an "AI banker". Owner's reason: *"A CFO takes on the responsibility of internal finance, which we should not touch."* The boundary is now in SYSTEM_PROMPT: the agent advises, explains and offers bank services; the customer decides and 放行s. It never runs the SME's internal finance: no bookkeeping, no managing their books, payroll or budgets, and no acting as their finance function.
- **Reversal of an earlier rule.** This reverses "never use Hua Nan names in the app", for the pitch to Hua Nan. The name appears as text only, with no logo: the top-bar lockup reads "tecxmate | 華南銀行 / Hua Nan Bank". The data stays fictional and labelled 示範, with bank code 999. Real product names (華南銀行+, 隨行保鑣, Fast-ID, 雷神, 華寶) and the real bank code 008 stay banned, and a test pins that.
- **C008 limit cap (lead):** the suggested limit is the lower of affordable × 0.8 (D 0.6, E 0) and 30% of annual revenue (示範). The bank view shows requested vs suggested.

## Update: real-style sign-in; nothing blocks the demo

- **[niko]: "Do not put fictional things in the sign-in. Do not put part of the demo setting in the UI."** The sign-in is now a real-style flow: 個人 (mobile + birthday) or 企業 (統一編號 + the representative's mobile and birthday), then 取得驗證碼, OTP, consent, dashboard. The OTP arrives as an illustrated phone-notification banner from 「華南銀行」, and tapping it fills the box. Persona cards, demo hints and the 「示範：已模擬…」 lines are gone. Presenter access is the URL `?as=` only, documented in DEPLOY.md. 示範 stays as an honesty label on figures. A footer reads 「NTU × 華南銀行 FinTech Hackathon 原型 · 資料皆為模擬」 on both pages.
- **[niko]: "Do not put any blocking on my demo."** Sign-in and approval-code failures no longer lock. They raise risk signals instead: 「多次驗證失敗」 joins the review lane's risk flags, and approvals return `risk_flag` after 5 bad codes. Old locked approvals recover to pending. Quotas were raised and moved to `wrangler.jsonc` vars. The gateway's content blocks are kept: 警示帳戶, injection, said-vs-done holds and staff review.
- **Bug: raw tool status reached the customer** ("Not done: verify" ×5). The workspace now maps failures to one plain inline sentence and never writes tool status into the chat.

## Update: Jensen's input (聯徵 firewall, 商機, action levels) and the two-view console

- **[jensen] 聯徵 firewall.** JCIC forbids using 聯徵 data for marketing. The opportunity and acquisition side (check-up, forecast, service plan, SME-facing factors, 商機 list) never reads the bureau. The bank's scorecard reads it only after a loan application, because the loan e-sign grants a separate credit-inquiry consent (source `jcic`, 180 days). Before that the factor shows 「待授權查詢」 and is left out of the score, and leverage uses a 他行 repayment estimate. The bank view states 「聯徵資料僅用於授信審查，不回流行銷」. Tests pin that no bureau field reaches customer or opportunity payloads, before or after the consent.
- **[jensen] 商機 Opportunities** (console, bank side). SMEs are ranked by cash gap, overdue receivables and FX need, and the list includes 「目前不需新增融資」 answers. Prospects appear as invitations to the free check-up until their own consent. Deterministic and labelled 示範.
- **[jensen] Action levels.** L1 info, L2 analysis/recommendation, L3 controlled workflow and L4 human decision (credit, signing, drawdown) are shown as small text labels on the console timeline. They are labels on the existing gateway, not new logic.
- **[niko] Customer view vs bank view, "lines, not boxes".** Both pages carry a 「客戶端 | 行內」 switch with a different top-rule colour (purple / navy). Console columns are plain and divided by hairlines. The role legend moved to System → 誰能做什麼. System is one column of full-width sections. SCHEMA bumped to `tw-2026.12.04-7-consultant` so every tenant reseeds with the consultant seed strings.

## Update: the demo admits anyone

- **[niko]: "You keep on blocking me on my own login… You should let everyone in."** Any sign-in now succeeds. Known phone and birthday map to the seeded customer. Unknown details create a customer on the fly in that tenant: on the business tab, a copy of 旭日's dataset (「新創客戶 {統編末三碼}」, which also appears in 商機); on the personal tab, a copy of 林美玲's accounts and cards. Inputs are lenient (8–10 digit mobile, any parseable date, optional 8-digit 統編), and only an unusable field gets an inline hint. The SMS banner code always works, and any other 6 digits also sign in, with a console risk flag. Real KYC (the bank's 身分驗證 plus 工商憑證) is out of scope for the prototype.

## Update: one language at a time, a two-pane bank view, a page that never scrolls ([niko], relayed by the lead session)
- **One language at a time.** The owner's rule: never English and Chinese side by side, because the toggle exists. Each card field that the domain writes in Chinese now has an `_en` twin (credit factors, alerts and products, loan documents and programme, FX declaration lines, external-profile news, consent items, plan step details, industry names). The renderers pick one. `test/i18n.test.mjs` renders every card template in EN through the real `public/cards.js` and fails on any Chinese outside registered proper nouns. Older bilingual literals (mostly in console.js and the System tables) go through a display filter in `common.js` (`oneLang`). It keeps only the current language's half of a "中文 English" or "English (中文)" string and never touches chat, transcripts, quotes or inputs. The AI is told to reply only in the screen's language, with no glosses.
- **Bank view = two panes.** "Only show what needs to be shown." Left: one row per company plus live guests, sorted by what needs the officer (待你核准 › 進行中 › 建議邀請健檢 › 不需融資), each with one bar and one status word. Right: the selected customer's ask and the AI recommendation in one line, the scorecard with its A–E band and the amount/tier ladder, a decision box only when an officer is needed, and 「AI 做了什麼」 (the timeline) collapsed. This replaces the Opportunities and Needs-you columns, the duplicate plan card and the other-conversations bar.
- **Approval tiers (示範).** T1 ≤ NT$1M credit officer; T2 ≤ NT$5M plus a section chief; T3 above plus a regional credit committee. These are demo thresholds, not Hua Nan's delegation table. The sign-off chain is display only: the demo officer's 核准 executes.
- **App shell.** On desktop the page never scrolls. Each pane scrolls inside itself, and the composer stays pinned. A draggable divider (keyboard ←/→, double-click to reset, ratio kept per page) sits between the panes on both pages.
- **Chat and the form agree on identity.** Each chat turn of a verified session tells the model it is verified, so it never asks for an SMS code after a form sign-in. While a code is outstanding, every reply re-shows the simulated SMS banner.

## Update: external agent access (MCP) is off ([niko])
- **[niko], on the MCP popover: "How to use? Does the bank plug in their own agent? How do we control that? If that is not trusted, put it away."** External agent access (MCP) is off. A production version would need per-agent identity (mTLS or signed client credentials), an allow-list of tools per agent, its own quota, and a kill switch. Until then the bank's channels are the app and branch staff only.
- How: the wrangler var `MCP_ENABLED` defaults to `"false"`, and every `/mcp/*` route answers 404 while it is off. `whoami` no longer returns an `mcp_url`. The console's MCP nav item and popover are gone. The code stays, and `test/e2e.mjs` needs `MCP_ENABLED=true` in `.dev.vars` for its MCP checks.

## Update: tiered approval authority by amount and risk (示範) ([niko])
- **[niko], by voice, as the lead read it:** the approvable loan amount should drive tiered approval authority (分層核決權限). Below the first amount, one staff member approves with one click. Above it, review comes in layered, risk-tiered stages.
- Rules (deterministic, `credit.ts` `approvalTier`, demo thresholds and not Hua Nan's delegation table):
  - **T1:** ≤ NT$1M, grade A–C, within the suggested limit and 信保-eligible. One officer, one click.
  - **T2:** ≤ NT$5M, or at most 20% over the limit, or not guarantee-eligible. Officer + branch manager.
  - **T3:** > NT$5M, grade D/E, or more than 20% over the limit. Officer + manager + credit committee, with an AI 5P memo (People, Purpose, Payment, Protection, Perspective) built only from the scorecard.
  - A risk flag raises a case one tier: overdue receivables above 30% (from the domain), or a said-vs-done mismatch or a 警示 hit (from the evidence layer at decision time).
- Each 核准 is one sign-off. The domain records it on the change request and executes only after every required role has signed. A senior role may fill an open junior slot, never the reverse, and the same role cannot sign twice. The console's decision box has a 簽核身分 picker (經辦 / 主管 / 授審會). T1 shows a single 核准 button.
- The customer sees only 「銀行審核中（共 N 道審核，已完成 k 道）」: never the tier, the grade or the roles. A test pins this.
- **Consequence for the demo:** 旭日 asking NT$600k is within the suggested limit (raised to NT$620k: the grade-C limit factor went from 0.8 to 0.9), so its base tier is T1. Its 48% overdue receivables raise it to **T2**. NT$5M → T3.
