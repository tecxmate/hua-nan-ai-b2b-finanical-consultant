---
title: Banking Agent — voice agent that acts through an independent Trust Gateway (hackathon)
type: decision
slug: 2026-12-04-banking-agent-hackathon
date: 2026-12-04
attributed_to: [niko, claude-agent]
belongs_to: [niko]
source: chat
status: active
tags: [hackathon, banking, cloudflare, durable-objects, mcp, voice, trust-gateway, taiwan-banking]
related: [2026-10-04-snapshot-to-object-storage]
---

## Summary

For the NTU × 華南銀行 FinTech Hackathon on 2026-12-04, [niko] asked for a bank customer-service agent that can **take action**, not only talk. His reason was that Tecxmate's voice agents already listen and speak well, but none can safely act. The result lives in `banking-agent/` and is live at https://bank.tecxmate.com (also https://formosa-demo-bank.niko-tecx.workers.dev).

## Decisions

- **An independent Trust Gateway decides every action, not the LLM.**
  - The AI is the 經辦 (maker) and can never 放行 (approve).
  - The customer approves with a code bound to the amount and payee. The code is never sent to the model.
  - This follows the internal research brief ("authentication ≠ transaction intent") and the FSC's 2026-10-13 agentic-AI consultation (zero trust, least privilege).
- **The rules follow real Taiwan practice, not an invented system.** [niko] said the judges are bankers and should see familiar terms. The research is in `banking-agent/docs/research/`. The rules: 約定 T+2, 非約定 5萬/10萬/20萬, 警示帳戶 + 165, 掛失停用 / 爭議帳款, 拒絕行銷 + 共同行銷 consent. The NT$500k manual-review line is labelled as a demo threshold because no rule sets it.
- **The bank stays fictional** (bank code 999): no Hua Nan names, apps, 雷神 or code 008.
- **Hosting is Cloudflare, on [niko]'s instruction:**
  - one Worker
  - one SQLite-backed Durable Object per visitor, so judges get isolated banks
  - a global limiter DO for a fail-closed quota (40 per visitor, 200 per IP per day, 2,000 per day), copied from `web/` Ask
- **The agent loop is our own, on the Messages API, not Claude Managed Agents.** The gateway must sit next to the data, and our MCP and HTTP tools share the same path. Managed Agents is a roadmap item.
- **The design follows the Tecxmate design system,** which [niko] asked for.
- **Integration for existing voice agents:** a remote MCP endpoint per visitor, `/mcp/<tenant>`. The agent acts on the same bank a judge watches in the console.

## Open

- The `ANTHROPIC_API_KEY` Worker secret must be set by [niko]. Until then, chat replies "No valid Anthropic credentials", while MCP and the console work.
- Hua Nan facts come from search extracts, because hncb.com.tw refused fetches from the sandbox. Verify them before quoting.

## Later the same day: the AI recommends, staff accept ([niko])

- **The problem [niko] raised.** If the AI handles a case end to end, the clerk still re-checks everything, so the time just moves from doing to checking. Decision: neither pure copilot nor end-to-end-then-full-review. Autonomy is **tiered by risk**, review is **by exception**, and the review is made **cheap**:
  - field-level evidence: the quote plus its audio clip
  - code-run checks shown as ✓
  - a deterministic said-vs-done check
  - fast or full lanes
  - QA sampling
  - correction rates that earn or lose autonomy per action type
  - a clerk-led mode in which the AI only suggests
- **Said-vs-done hold.** A payment whose amount or payee differs from what the customer said is held before the customer sees any 放行 card, and becomes an officer change request. This was found live: a 200,000 payment after the customer said 2萬 was reaching the customer card. It is now fixed and tested.
- **Card loss exception.** Protective actions (卡片掛失 or 暫停) still run at once to limit the customer's liability (the 24-hour rule), then go to post-review. [niko] can change this.
- **Recordings.** Transcripts, audio (behind a consent notice) and logs are kept per session until the visitor resets. This is demo retention, not a policy.
- **Retail scope added.** 約定 and 非約定 transfers, the card bill, 定存 解約 and 續存, 金融卡掛失 and 證券開戶. The 證券 rules were checked against sources: adulthood at 18, the TWSE online-opening standard, 金融消費者保護法 §9, foreigner registration, and 共同行銷管理辦法 §11.
