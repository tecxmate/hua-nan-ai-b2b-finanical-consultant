# v3: AI recommends, staff review and accept; transcripts, logs and audio kept

Niko's requirement: the AI makes *recommended* changes. The transcripts, logs and audio of the actual interaction are kept, and a human employee reviews each change and accepts it before it takes effect.

## Policy (which actions wait for staff)

| Kind | Examples | Flow |
|---|---|---|
| Reads | balances, statements, forecast, FX | run immediately |
| Money the customer authorises | transfer_funds, pay_supplier, pay_card_bill, terminate_deposit, securities e-sign | customer 放行 as now. A gateway **review** outcome now becomes a staff change request: staff accept → the customer gets the 放行 card |
| Account / service changes | update_contact_preferences, open_dispute, renew_deposit, request_financing_consult, grant/revoke_consent, securities application final approval | become a **change request**; nothing changes until staff accept |
| Protective | freeze_card, report_lost_debit_card | run immediately (a loss report must take effect at once to limit liability), then a change request with source `protective_post_review` asks staff to confirm |
| Blocked | 警示帳戶, injection, … | blocked; logged; no request |

## Domain (owner: domain agent) — `src/domain/*`

Table `change_requests(id, session, customer_id, action, params, summary, before, after, source, gateway, status, created, reviewer, reviewed_at, review_note, result)`.
- `source`: `staff_required` | `policy_review` | `protective_post_review`
- `status`: `pending` | `accepted` | `rejected` | `executed` | `failed`

`execute()` output for these: `{status:"PENDING_STAFF_REVIEW", change_request_id, message}`. The message tells the agent to explain that a bank officer will review it, and that the customer is notified.

Exports from runtime.ts:
- `listChangeRequests(db, status?)` returns rows with the JSON fields parsed
- `decideChangeRequest(db, id, accept, reviewer, note, now?)`. On accept it executes the action. For a policy_review payment, accept creates the customer approval card instead and returns it.
- `consoleSnapshot` gains `change_requests`.

## Worker (owner: worker agent) — `src/index.ts`, `src/bank-do.ts`, `src/mcp.ts`

BankDO tables (underscore = Worker-owned, survives domain reset only via reseed):
- `_interactions(id, sid, ts, role, text, channel, audio_id, meta)`. `role` is customer | agent | tool | system.
- `_audio(id, sid, ts, mime, bytes BLOB, duration_ms)`. Max 2 MB per clip; audio/webm, ogg, mp4 or wav.

How the logging works:
- `chat()` logs the customer line (with `audio_id` if the request body has it), every tool call (role tool, text = tool + gateway decision) and the agent reply.
- HTTP tool calls and MCP tool calls log role tool too.

HTTP endpoints:
- `POST /api/audio?sid=&role=customer` with the raw body → `{audio_id}`
- `GET /api/audio/:id` returns the clip, for this tenant only
- `GET /api/interactions?sid=` returns `[{id, ts, role, text, channel, audio_id}]`
- `GET /api/review?status=` returns `{requests:[...change request + transcript: interactions of its session + logs: audit+gateway rows of its session]}`
- `POST /api/review/:id {accept: bool, reviewer: string, note?: string}`. The decision is also logged as role system.
- `POST /api/chat` accepts an optional `audio_id`.

MCP, so an external voice agent can store its call:
- `POST /mcp/:tenant/audio?session_id=&role=customer|agent` with the raw body → `{audio_id}`
- MCP tool `log_transcript {session_id, role, text, audio_id?}`. No gateway, always allowed.

Recording notice and retention: demo-only, and clips are kept until the tenant is reset. Say so in the DEPLOY.md and README text.

## UI (owner: design agent) — `public/**`

Customer app:
- Before the first mic use, a one-time notice: 「本服務將錄音並保存對話紀錄，以確保服務品質與交易安全（示範）」 with 同意 / 不同意 buttons. Choosing 不同意 means typing only.
- While speech recognition runs, MediaRecorder records the same utterance. Upload it, then send the chat turn with the returned `audio_id`.
- Messages that have a recording show a small 「已錄音」 mark.
- A `PENDING_STAFF_REVIEW` output shows a card: 「已送行員審核 · Sent to a bank officer for review」.

Console:
- A new top section 「待審核變更 Change requests」 listing the requests and their statuses.
- Clicking one opens a detail panel showing:
  - the summary, the before → after diff, the gateway decision and reasons
  - **the transcript timeline**: customer, agent and tool lines with timestamps and an `<audio controls>` player per clip
  - the audit and gateway logs for that session
- At the bottom, a reviewer name (default 「行員 A」) and a note, with 核准 Accept / 退回 Reject buttons. The result shows inline.
