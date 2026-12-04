---
title: Jensen
type: stakeholder
slug: jensen
date: 2026-12-04
role: teammate
source: chat
status: active
tags: [teammate, hackathon, research, banking, compliance]
related: [2026-12-04-banking-agent-sme-journey, niko]
---

## Summary

Jensen is a teammate on the NTU × 華南銀行 FinTech Hackathon (2026-12-04). Their research on Taiwan SME banking practice shaped the bank side of the Banking Agent demo. The lead session relayed their input; Jensen did not write in this repo directly.

## Input on record

- **聯徵 firewall.** JCIC forbids using 聯徵 data for marketing, so the opportunity side (health check, forecast, plan, SME factors) must never read it. Credit review reads it only after a loan application with a separate credit-inquiry consent. See [the SME journey decision](../decisions/2026-12-04-banking-agent-sme-journey.md).
- **商機 list** that also says 「目前不需新增融資」, so the tool is not a loan-pushing machine.
- **Action levels L1–L4.** L1 information, L2 analysis/recommendation, L3 controlled workflow, L4 credit decision, signing and drawdown (humans only). These are labels on the existing gateway.
