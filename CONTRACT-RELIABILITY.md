# v4: reliable review: checking costs far less than doing

Builds on CONTRACT-REVIEW.md. Goal: an employee never re-does the case. Code proves what code can prove, each field carries its evidence, and only exceptions get a full review. Autonomy per action type is earned from measured correction rates.

## Domain (owner: domain agent)

1. **`checks` on every Decision.**
   - `Decision.checks: {id, label_zh, label_en, pass: boolean, detail}[]`, computed by evaluate() for the action.
   - IDs: `identity_verified`, `within_nonreg_limits`, `payee_registered`, `payee_effective`, `not_alert_account`, `no_injection`, `sufficient_balance`, `consent_valid`, `age_ok`, `under_internal_threshold`. Include only the ones relevant to the action.
   - Change requests store them.
2. **Reviewer edits.**
   - `decideChangeRequest(db, id, accept, reviewer, note, now?, edits?)`. `edits` is a partial params object the reviewer corrected, e.g. `{amount: 20000}`.
   - Accepting with edits re-runs `evaluate()` on the edited params. It cannot bypass a block.
   - Store `outcome`: `accepted_as_is` | `accepted_with_edits` | `rejected`.
3. **QA sampling.**
   - Auto-executed write actions (protective ones, plus allow-decision writes such as `pay_card_bill`) are sampled into the queue as `source: "qa_sample"` with status `executed`.
   - Rate: `QA_SAMPLE_RATE` = 0.2 for the demo, via a deterministic hash of the session id and request count, so tests are stable. Label the rate 示範.
4. **Correction stats.**
   - `correctionStats(db)` returns `[{action, decided, accepted_as_is, accepted_with_edits, rejected, correction_rate, autonomy: "auto"|"one_click"|"human_led", recommendation}]`.
   - Autonomy tiers come from a constant policy table (the earlier table). The recommendation says 「可提升自主層級」 when there are ≥ 20 decisions and the correction rate is < 2%, and 「應降低自主層級」 when the rate is > 10%.
   - Seed a small **simulated** pilot history, labelled `simulated: true` and shown as 「模擬試行資料（示範）」, so the tile isn't empty. Live decisions are added on top.

## Worker (owner: worker agent)

1. **Evidence builder (deterministic).**
   - For each change request and approval, match its key fields (amount, payee or account, card number, deposit id, channel switches) against this session's customer `_interactions`.
   - Amounts are normalised: 2萬 / 2 萬 / 20,000 / 兩萬 / NT$20000 all mean 20000. Also handle 千, 百萬 and 億.
   - Each match gives `{field, value, quote, interaction_id, audio_id, ts}`. The quote is about 40 characters around the match.
2. **Mismatch check (independent of the LLM).**
   - Compare each field the action uses with what the customer said.
   - Output `mismatches: [{field, said, action}]`, e.g. the customer said 2萬 but the action is 200000.
   - A field with no evidence at all → `missing_evidence: [field]`.
3. **Lanes.**
   - `lane: "fast"` when all checks pass, every key field has evidence, there are no mismatches and no risk flags. Otherwise `lane: "full"`, with `lane_reasons`.
   - Risk flags:
     - first payment to this payee
     - amount ≥ 100k
     - customer age ≥ 65 (the 高齡關懷 rule; seed a 70-year-old retail customer C006 if the domain agent hasn't)
     - distress or scam words in the customer's lines: 投訴, 生氣, 騙, 警察, 檢察官, 監管帳戶, 解除分期, 不要告訴
     - the agent's reply contradicts the gateway, e.g. it claims "done" while the action is pending
3b. **Optional LLM cross-check.** If `CHECKER_MODEL` is set (default unset), call `claude-haiku-5-5` with only the customer lines and the action JSON, asking "does the action match what the customer asked? yes/no + field". Store it as `llm_check`. The deterministic check is the one that decides the lane; the LLM check only adds a flag.
4. **API.**
   - `GET /api/review` items gain `checks`, `evidence`, `mismatches`, `missing_evidence`, `lane`, `lane_reasons` and `outcome`.
   - `GET /api/review/stats` → correctionStats.
   - `POST /api/review/:id` accepts `edits`.
5. **Clerk-led mode (AI alongside the clerk).**
   - `POST /api/sessions/:sid/takeover {clerk}` sets mode=clerk; `POST /api/sessions/:sid/release` sets it back to agent.
   - **In clerk mode a customer chat turn:**
     - The AI runs with **read-only tools only**, plus a `suggest_action` tool that stores a suggestion instead of executing.
     - It writes a draft reply.
     - Nothing is sent to the customer except 「行員已接手，請稍候」. The draft goes to `_suggestions(id, sid, ts, draft_reply, actions JSON, status)`.
   - `GET /api/sessions/:sid/suggestions`.
   - `POST /api/sessions/:sid/send {text, suggestion_id?}`: the clerk's (edited) reply goes to the customer and is logged as role `clerk`.
   - `POST /api/sessions/:sid/act {suggestion_id, action_index, edits?}`: the clerk executes a suggested action through `execute()`, so the same gateway applies.
   - `GET /api/messages?sid=&after=` lets the customer app poll for clerk messages.
   - `GET /api/sessions` lists sessions with mode, customer, last line and unread count, for the console.

## UI (owner: design agent)

- **Console review queue:**
  - Two tabs, 「快速核准 Fast lane」 and 「完整覆核 Full review」, with counts.
  - **Fast-lane items** are a compact card: summary, checks shown as "6/6 ✓", the 2–3 evidence quotes each with a ▶ 5-second clip, and a single 核准 button. Target: under 30 seconds.
  - **Full-review items:**
    - The lane reasons appear as a banner, with mismatches highlighted (said vs action).
    - Each field is editable, with its evidence beside it.
    - The full transcript is collapsed by default, with a 「展開完整對話」 toggle.
  - QA samples are marked 「抽樣查核 QA sample」.
- **Console tile 「AI 修正率 Correction rate」:** per action type it shows decided, % as-is / edited / rejected, the autonomy tier badge and the recommendation. Simulated rows are labelled 示範.
- **Console 「對話 Sessions」 panel:**
  - A list of live sessions with a 「接手 Take over」 button.
  - The takeover view has the customer transcript on the left. On the right are the AI's suggestions: an editable draft reply with a 「送出」 button, and suggested actions each with an 「執行」 button showing the gateway decision.
  - A 「交還 AI」 button returns the session to the agent.
- **Customer app:** poll `/api/messages`. Clerk messages appear with a 「行員」 label, and while a clerk is on the case a small banner reads 「行員已接手」.
