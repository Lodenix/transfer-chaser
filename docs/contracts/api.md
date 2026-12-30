# HTTP API

Served by `apps/server`. Owner: Ibrahim. Used by the web app (Salman, Muhammad).

- Base path: `/api`. JSON in and out, except uploads, which are `multipart/form-data`.
- Login uses a session cookie (`HttpOnly`, `Secure`, `SameSite=Lax`). Every route except `POST /api/session`, `GET /api/demo/*` and `POST /webhooks/agentmail` requires it.
- Lists return `{ "items": [...] }`.
- Errors return a status code and this body:

```json
{ "error": { "code": "invalid_field", "message": "The transfer date is in the future.", "field": "transfer_time" } }
```

Error codes: `unauthenticated`, `forbidden`, `not_found`, `invalid_field`, `upload_rejected`, `transition_not_allowed`, `conflict`, `internal`.

## Routes

### Session

| Method and path | Body | Returns |
|---|---|---|
| `POST /api/session` | `{ email, password }` | `200 { user }` and sets the cookie |
| `DELETE /api/session` | | `204` |
| `GET /api/session` | | `200 { user }` or `401` |

### Users

No route creates a user. Test users come from the seed script (`npm run seed`); see [data-model.md](data-model.md#user).

### Cases

| Method and path | Body | Returns |
|---|---|---|
| `GET /api/cases` | | `200 { items: CaseSummary[] }`, open cases first, then by `next_deadline_at` |
| `POST /api/cases` | multipart: `alert`, one file of type JPG, PNG, WebP, HEIC or PDF, at most 10 MB. The server stores the original untouched as evidence and passes it to `extractAlert()` | `201 { case, extraction }`, status `needs_review`. `422 upload_rejected` if the image shows a PIN, BVN, full card number or one-time code |
| `GET /api/cases/:id` | | `200 { case, events, drafts }` |
| `PATCH /api/cases/:id` | Any case field the user may correct | `200 { case }`. Only while `needs_review` |
| `POST /api/cases/:id/confirm` | | `200 { case, draft }`. Moves to `ready_to_send` and creates the complaint draft |
| `POST /api/cases/:id/mark-sent` | `{ sent_at }` | `200 { case }`. Moves to `awaiting_ack` and sets the first deadline |
| `POST /api/cases/:id/tracking-number` | `{ tracking_number }` | `200 { case }`. Moves to `first_review` |
| `POST /api/cases/:id/second-review` | | `200 { case, draft }`. Moves to `second_review` |
| `POST /api/cases/:id/bank-decision` | `{ decided_at }` | `200 { case }`. Records `bank_decision_recorded`. Only in `first_review` or `second_review`; does not change the status. `400 invalid_field` if `decided_at` is in the future |
| `POST /api/cases/:id/confirm-credit` | `{ credited_at }` | `200 { case }`. From any open status, moves to `closed`, reason `credited`. `409 transition_not_allowed` if already closed |
| `POST /api/cases/:id/withdraw` | | `200 { case }`. From any open status, moves to `closed`, reason `withdrawn`. `409 transition_not_allowed` if already closed |
| `GET /api/cases/:id/cbn-file` | | `200 { cbn_file }`: every date, letter and evidence link in order |

### Drafts

| Method and path | Body | Returns |
|---|---|---|
| `PATCH /api/drafts/:id` | `{ body }` | `200 { draft }`. Only before approval |
| `POST /api/drafts/:id/approve` | | `200 { draft, send }` where `send` is `{ to, cc, subject, body }` for the user to send from their own email |

### Demo (public, made-up data only)

| Method and path | Returns |
|---|---|
| `GET /api/demo/cases` | `200 { items: CaseSummary[] }` with the `simulated: true` flag |
| `GET /api/demo/cases/:id` | `200 { case, events, drafts }` |

### Webhooks

| Method and path | Notes |
|---|---|
| `POST /webhooks/agentmail` | Signature checked first; see [inbox.md](inbox.md). Returns `204` quickly and processes after |

## Shapes

```ts
type CaseSummary = {
  id: string;
  code: string;            // "CH-0007"
  status: CaseStatus;
  amount_kobo: number;
  currency: "NGN";
  sending_bank: BankId;
  receiving_bank: BankId;
  next_deadline_at: string | null;
  next_action: string | null; // "Ask the bank for a tracking number"
  simulated?: true;           // demo data only
};
```

`case`, `events` and `drafts` use the shapes in [data-model.md](data-model.md). `extraction` uses the shape in [ai-output.md](ai-output.md).
