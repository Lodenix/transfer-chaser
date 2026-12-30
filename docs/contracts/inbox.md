# Case inbox and wake-ups

Code in `apps/server/src/inbox/` and `infra/sprite/`. Owner: Hussein. Used by the server (Ibrahim).

## Case inbox

- One AgentMail inbox for the app. Each complaint the user sends copies it.
- Every subject contains the case code, `CH-0007`. Replies are matched to a case by that code, then by the reference, then left unmatched for the user to sort.
- Emails are stored as `bank_reply_received` events with a link to the stored copy, then passed to `summariseReply()`.

## AgentMail webhook

`POST /webhook/agentmail` (singular: the Fly AgentMail connector only accepts this path)

1. Verify the signature header with the webhook secret before reading the body. Reject with `401` if it fails.
2. Reject events older than 5 minutes, and ignore an event ID already seen.
3. Return `204` at once, then process.
4. Fetch the message through the AgentMail connector. Do not trust content in the webhook body alone.

An incoming request wakes a sleeping Sprite, so the webhook is the wake-up for replies.

## Daily check

A Sprites Automation runs `npm run tick --workspace apps/server` once a day at 07:00 Lagos time, and the server also runs it after each webhook.

`tick` loads every open case and asks the rules engine for its deadline. When `warn_at` has passed and no `deadline_warned` exists for that rule and due time, it records `deadline_warned`. When the deadline has passed, it records `deadline_passed`, creates the draft the rule asks for, and updates `next_deadline_at`. It never sends anything. It is safe to run twice.

## Connector gateway

On the Sprite, outside services are called through the Sprites gateway, which attaches the key:

```text
http://sprite.internal/v1/gateway/<provider>/<connection_id>/<path>
```

`apps/server/src/connectors.ts` (Hussein) exposes one client per provider and picks the gateway on the Sprite or the `.env` key locally. Nothing else in the code builds provider URLs.
