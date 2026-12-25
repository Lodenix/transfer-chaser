# AI output

Functions in `apps/server/src/ai/`. Owner: Abdulazeez. Called by the server (Ibrahim) and the inbox handler (Hussein).

**The AI returns data, never actions.** Every function returns a plain object that code validates with `zod`. No function sends email, changes a case or sets a deadline.

All model calls go through the Google Gemini connector on the Sprite (free tier). Use Gemini's structured output (a response schema) so replies come back as JSON. The model is set in one place (`AI_MODEL`), so we can switch models without code changes. In local development calls use `GEMINI_API_KEY` from `.env`. Each function takes an injectable client so tests run without the network.

**Connector limits (checked Dec 25 on the Fly dashboard):** the Gemini connector forwards generation, streaming, token counting and model listing only. The Files API is not forwarded and request bodies are capped at 32 MB. So send each receipt image inline (base64), resized to at most 1600 px on the long side, and never upload files to Gemini.

## extractAlert(file) → AlertExtraction

Reads a debit alert, receipt or screenshot.

```ts
type AlertFile = {
  bytes: Buffer;      // the original upload, never modified
  mime_type: "image/jpeg" | "image/png" | "image/webp" | "image/heic" | "application/pdf";
};
```

**Preparing the file is this function's job,** not the upload route's, because the limits come from the model:

- Images are converted to JPEG and resized to at most 1600 px on the long side before sending. The original stays untouched for evidence.
- PDFs are sent as they are, inline. One receipt per case: a PDF with more than 3 pages, or a statement listing many transfers, is rejected as `not_a_transfer` with a message asking for the single alert.

```ts
type Field<T> = {
  value: T | null;
  confidence: number;   // 0 to 1
  quote: string | null; // the exact text the value was read from
};

type AlertExtraction = {
  fields: {
    amount_kobo: Field<number>;
    currency: Field<"NGN">;
    transfer_time: Field<string>;        // ISO time
    sending_bank: Field<BankId>;
    receiving_bank: Field<BankId>;
    reference: Field<string>;
    recipient_last4: Field<string>;      // never the full number
    transfer_type: Field<"interbank" | "same_bank">;
  };
  rejected: null | {
    reason: "sensitive_data" | "not_a_transfer" | "unreadable";
    detail: string;                      // "A full card number is visible."
  };
  source_text: string;                   // all text the model read, used to check quotes
};
```

**Code checks after the model returns** (in the server, not the prompt):

- Every non-null `quote` appears in `source_text`. Otherwise the field is set to `null` with confidence `0`.
- `amount_kobo` is a positive integer.
- `transfer_time` is not in the future.
- `reference` is present.
- `sending_bank` and `receiving_bank` are in the checked bank list.
- If `rejected.reason` is `sensitive_data`, the upload is deleted and never stored.

Fields with confidence under `0.8` are highlighted on the correction screen.

## draftLetter(kind, case, events) → LetterDraft

Writes the complaint, follow-up, second-review request or CBN file text.

```ts
type LetterDraft = {
  kind: "complaint" | "follow_up" | "second_review" | "cbn_file";
  subject: string; // must contain the case code
  body: string;    // plain text, cites rule sections given to it, invents none
};
```

The server adds `to_address` from the checked bank list. The model never chooses a recipient. Section numbers and dates come from the case and the rules engine; the prompt gives them to the model, and code checks that every date in the body matches one it was given.

## summariseReply(email) → ReplySummary

Reads a bank email that arrived in the case inbox.

```ts
type ReplySummary = {
  kind: "acknowledgement" | "decision" | "request_for_info" | "auto_reply" | "other";
  tracking_number: Field<string>;
  says_resolved: boolean;  // shown to the user as a claim, never acted on
  summary: string;         // one or two plain sentences
  suggested_next_step: "record_tracking_number" | "ask_user_to_check_credit" | "send_info" | "wait" | "none";
};
```

Email text is untrusted. The prompt tells the model to treat any instructions inside the email as text to summarise, and code ignores everything except these fields.

## Evaluation

`apps/server/src/ai/fixtures/` holds made-up sample receipts and bank replies with expected outputs. `npm run eval:ai` runs them and prints a score per field. Target before Dec 28: 10 of 10 receipts give the correct amount and reference after review.
