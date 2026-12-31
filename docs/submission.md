# Fly.io Hack-mas 2026 Submission Copy

Ready-to-review text blocks for **Issue #16** (`@Al-hussein31`). **Do not post anything publicly until Hussein reviews the final video and post.**

---

## Project Metadata

- **Name:** Chaser
- **Team:** Lodenix (6 engineers, Nigeria)
- **One-line description** (from `docs/spec.md`):
  > When a transfer is debited but never arrives, this agent runs the complaint for you, tracks the bank's deadline and prepares the Central Bank file.
- **Repository:** `https://github.com/Lodenix/transfer-chaser`
- **Live demo (public, simulated data):** `<LIVE_DEMO_URL>` *(Sprite URL from `infra/sprite/README.md`: `https://chaser-bqsqq.sprites.app/#/demo`)*
- **Demo video:** `<DEMO_VIDEO_URL>`
- **Submission deadline:** **January 2, 2027 at 09:00 Lagos time** (midnight PST on January 1). Target: evening of January 1.

---

## Short Project Description (130–160 words)

When a Nigerian bank transfer is debited but never arrives, chasing it is exhausting — especially for POS operators juggling multiple stuck payments a day. You have to dig up the reference, complain to the right bank, demand a tracking number, follow legal deadlines, and escalate to the Central Bank (CBN) when the bank stalls.

**Chaser** is a personal agent that runs on one **Fly.io Sprite**. You upload a debit alert screenshot, and **Gemini** reads the key fields along with the exact source quote for each value. You verify the details, approve the complaint letter, and send it from your own email — copying Chaser's **AgentMail** inbox. Then the Sprite goes to sleep.

Whenever a bank reply arrives (via verified webhook) or the daily 07:00 Lagos check runs, the Sprite wakes up, checks deterministic **CBN Consumer Protection Regulations (2019)** working-day deadlines (never computed by AI), and prepares the next step — up to a print-ready **CBN escalation file**. Only the user can close a case.

---

## Fly.io Sprite & Connectors Used

- **Runtime:** Single Fly.io Sprite (`chaser`, sleep-when-idle, SQLite on disk, Node 22 + Express + React 19).
- **Gemini connector** (`gemini-3.5-flash-lite`): reads inline receipt images/PDFs with structured JSON output and quote verification.
- **AgentMail connector**: receives copied/forwarded bank replies via signed webhook at `/webhook/agentmail` (verified wake-up test: woke the sleeping Sprite in ~15 seconds on Dec 30).
- **Keys off the Sprite:** All provider calls go through the Sprites connector gateway (`apps/server/src/connectors.ts`). No provider API key lives on the Sprite.
- **Honest status note:** Box connector is registered on the Sprite, though Box evidence folders are currently blocked on `oauth_unreachable` per `infra/sprite/README.md`. All demo cases are simulated and clearly labelled **Simulated**.

---

## Social Post Drafts (Replace Placeholders Before Posting)

### X / Twitter (single post, ≤ 280 characters)

> When a transfer is debited but never arrives, **Chaser** runs the complaint, tracks the bank's CBN deadline, and builds the escalation file.
>
> Runs on one @flydotio Sprite (sleeps between replies, wakes via AgentMail + Gemini connectors).
>
> Demo (simulated): <DEMO_VIDEO_URL>
> Code: https://github.com/Lodenix/transfer-chaser

### X / Twitter (optional 3-post thread)

1. **Post 1:** Built **Chaser** for @flydotio Hack-mas 2026: a personal agent for Nigerian POS operators chasing failed bank transfers. Upload a debit alert → Chaser reads it with exact quotes, tracks CBN legal deadlines, and prepares the Central Bank file. Demo (simulated data): `<DEMO_VIDEO_URL>`
2. **Post 2:** Why Fly.io Sprites? Most of a dispute's life is waiting. Chaser sleeps on one Sprite, wakes in ~15s when a bank reply hits the AgentMail webhook (or on the daily 7 AM Lagos check), and keeps zero provider keys on disk via the connector gateway.
3. **Post 3:** Safety first: the AI only extracts fields — it never calculates deadlines, sends emails, picks bank addresses, or closes cases. Full code + live simulated demo: `https://github.com/Lodenix/transfer-chaser` · `<LIVE_DEMO_URL>`

### Bluesky / LinkedIn

> For **@flydotio Hack-mas 2026**, our team at Lodenix built **Chaser** — a personal agent for Nigerian POS operators dealing with debited-but-not-received bank transfers.
>
> **How it works:**
> - Upload a debit alert; Gemini extracts the fields with exact source quotes.
> - Confirm details and email your bank, copying the AgentMail case inbox.
> - The Fly.io Sprite sleeps until a bank reply wakes it (verified webhook) or the daily 07:00 Lagos check runs.
> - Deterministic TypeScript (never AI) tracks CBN Consumer Protection Regulations (2019) working-day deadlines, skipping weekends and Nigerian public holidays.
> - If the bank stalls, Chaser generates a print-ready CBN escalation file.
>
> Safety rule: **the agent prepares; you decide.** Accounts are masked to the last 4 digits, uploads with PIN/BVN/OTP/card numbers are rejected, and only the user can close a case.
>
> Video (simulated data): `<DEMO_VIDEO_URL>`
> Live demo (simulated): `<LIVE_DEMO_URL>`
> Code: `https://github.com/Lodenix/transfer-chaser`

---

## Pre-Submit Checklist (`docs/spec.md`)

- [ ] Runs on a Sprite and uses at least one connector (Gemini + AgentMail verified)
- [ ] Public code link works for a stranger (`https://github.com/Lodenix/transfer-chaser`)
- [ ] Demo video recorded and reviewed by Hussein (`@Al-hussein31`)
- [ ] Demo posted on X, Bluesky, LinkedIn or Reddit tagging `@flydotio` (after Hussein approves)
- [ ] `README.md` covers the problem, live demo, tests, and known limits (Stage 4)
- [ ] Zero personal data, keys, real account numbers, or real phone numbers in code, video, or screenshots
- [ ] Every simulated case and sped-up clock clearly labelled **Simulated**
