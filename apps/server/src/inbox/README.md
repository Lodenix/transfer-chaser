# inbox

The AgentMail webhook, reply matching and the daily `tick`. **Owner:** Hussein ([@Al-hussein31](https://github.com/Al-hussein31)).

Contract: [docs/contracts/inbox.md](../../../../docs/contracts/inbox.md). Verify the signature before reading anything.

| File | What it does |
|---|---|
| `webhook.ts` | `POST /webhook/agentmail`: checks the Svix signature and age, ignores repeats, answers 204, then files the email |
| `agentmail.ts` | The webhook and message shapes, and `getMessage()` through the AgentMail connector |
| `match.ts` | `matchReply()`: by case code in the subject, then by transfer reference, else unmatched |
| `store.ts` | What the inbox needs from storage, and a memory version for tests |
| `sqlite-store.ts` | The same on SQLite (tables `inbox_events` and `inbox_messages`, migration 3). A matched reply also records `bank_reply_received` on the case |
| `tick-store.ts` | The daily check's storage on SQLite: records `deadline_passed`, saves the letter a deadline asks for, moves the status and sets the next deadline, all in one transaction per case. `npm run tick` (`src/tick.ts`) runs it |

Bank emails are untrusted. Matching only decides which case's history an email is filed under. It never moves a case, sets a deadline or picks a recipient.
