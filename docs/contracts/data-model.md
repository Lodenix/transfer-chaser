# Data model

Stored in SQLite on the Sprite's disk. Owner: Ibrahim. Every other part reads and writes through the server's functions, never with its own SQL.

## Case

One stuck transfer.

| Field | Type | Notes |
|---|---|---|
| `id` | string | Internal ID |
| `code` | string | Shown to people and put in every email subject: `CH-0007` |
| `owner_id` | string | The user who opened it |
| `status` | `CaseStatus` | See the state machine below |
| `transfer_type` | `"interbank"` or `"same_bank"` | Chooses the J019 or F007 clock |
| `amount_kobo` | integer | Greater than 0 |
| `currency` | `"NGN"` | |
| `transfer_time` | ISO time | Not in the future |
| `sending_bank` | `BankId` | From the checked bank list |
| `receiving_bank` | `BankId` | From the checked bank list |
| `reference` | string | Session ID or transaction reference from the alert |
| `recipient_last4` | string or null | Last four digits only |
| `tracking_number` | string or null | Given by the bank when it acknowledges |
| `next_deadline_at` | ISO time or null | Set only by the rules engine |
| `next_deadline_rule` | `RuleId` or null | For example `annex-d-j019-first-review` |
| `box_folder_id` | string or null | Evidence folder |
| `opened_at` | ISO time | |
| `closed_at` | ISO time or null | |
| `closed_reason` | `"credited"`, `"withdrawn"` or null | Set only when the user closes it |

## CaseStatus

```mermaid
stateDiagram-v2
    [*] --> needs_review: alert uploaded and read
    needs_review --> ready_to_send: user confirms details
    ready_to_send --> awaiting_ack: user marks complaint sent
    awaiting_ack --> first_review: bank gives tracking number
    awaiting_ack --> cbn_ready: 3 days, no acknowledgement
    first_review --> second_review: first decision missed or refused
    second_review --> cbn_ready: second decision missed or refused
    needs_review --> closed: user closes
    ready_to_send --> closed: user closes
    awaiting_ack --> closed: user closes
    first_review --> closed: user closes
    second_review --> closed: user closes
    cbn_ready --> closed: user closes
    closed --> [*]
```

| Status | Meaning | Who moves it on |
|---|---|---|
| `needs_review` | The agent read the alert; the user must check every field | User |
| `ready_to_send` | Details confirmed; complaint draft waiting for approval | User |
| `awaiting_ack` | Complaint sent; waiting for a tracking number | Bank reply, deadline, or user |
| `first_review` | Acknowledged; waiting for the bank's first decision | Bank reply, deadline, or user |
| `second_review` | Second review requested; waiting again | Bank reply, deadline, or user |
| `cbn_ready` | The CBN file is prepared for the user to send | User |
| `closed` | The user confirmed the credit, or withdrew the case | Nobody |

**Closing.** From any open status, the user can close the case in one of two ways: confirm the money arrived (`closed_reason: "credited"`), or withdraw it (`closed_reason: "withdrawn"`). This includes `needs_review` and `ready_to_send`, because the money sometimes arrives before the complaint is sent. A closed case never reopens; a new problem is a new case.

Only the rules engine decides whether a transition is allowed. A bank reply or the daily check never moves a case to `closed`.

## CaseEvent

The case's timeline. Append only: events are never edited or deleted.

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `case_id` | string | |
| `at` | ISO time | |
| `type` | `EventType` | Below |
| `actor` | `"user"`, `"agent"`, `"bank"` or `"system"` | Who did it |
| `text` | string | One line a person can read |
| `evidence_url` | string or null | Box file, stored email, or upload |
| `data` | JSON or null | Extra fields for this event type |

**EventType:** `alert_uploaded`, `fields_extracted`, `fields_corrected`, `fields_confirmed`, `draft_created`, `draft_approved`, `complaint_sent`, `bank_reply_received`, `reply_summarised`, `tracking_number_recorded`, `deadline_set`, `deadline_passed`, `second_review_requested`, `bank_decision_recorded`, `deadline_warned`, `cbn_file_prepared`, `credit_confirmed`, `case_withdrawn`, `upload_rejected`.

- `bank_decision_recorded`: the user confirms the date of the bank's decision. Actor is always `user`; `data` is `{ "decided_at": "<ISO time>" }`. A bank email that looks like a decision is shown as a suggestion, never recorded by itself. The 30-day and 90-day windows count from this event.
- `deadline_warned`: the daily check warned the user that a window is about to close. Actor is `system`; `data` is `{ "rule_id": "<RuleId>", "due_at": "<ISO time>" }`. Recorded once per rule and window.

## Draft

A letter the agent wrote and the user may approve.

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `case_id` | string | |
| `kind` | `"complaint"`, `"follow_up"`, `"second_review"` or `"cbn_file"` | |
| `to_address` | string | From the checked bank list, never from the AI |
| `subject` | string | Always contains the case code |
| `body` | string | Plain text |
| `created_at` | ISO time | |
| `approved_by` | string or null | User ID |
| `approved_at` | ISO time or null | |

## User

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `email` | string | The address registered with their bank |
| `name` | string | |
| `password_hash` | string | Never sent to the web app |
| `consent_at` | ISO time | When they agreed to the test terms |

Users are created only by the seed script, `npm run seed`. There is no sign-up route, because every case is private. The script creates made-up test users, reads their passwords from `.env` (`SEED_PASSWORD`), stores only the hash and sets `consent_at`. A real operator is added the same way, after they agree in writing.

## Bank

A checked list in code (`apps/server/src/banks.ts`), not a table users can edit.

| Field | Type | Notes |
|---|---|---|
| `id` | `BankId` | `opay`, `providus`, `gtbank`... |
| `name` | string | |
| `complaint_email` | string or null | Only from the bank's official site, with the page it came from |
| `source_url` | string | Where the address was checked |
| `checked_at` | ISO date | |
