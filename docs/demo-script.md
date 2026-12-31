# Demo Video Script (90–110 seconds)

A shot-by-shot recording script for **Chaser** (Fly.io Hack-mas 2026, Issue #15). Every case, amount, reply, and sped-up clock in this demo is **simulated with made-up data**.

**Before recording (privacy check):**
- Only open the public simulated demo (`#/demo`) or seeded test cases. Every card must show **Simulated**.
- Confirm every account number is masked to the last four digits (`•••• 4821`).
- Hide browser bookmarks, desktop notifications, terminals with `.env`, and any personal emails or phone numbers.
- Add a clear on-screen caption **"Simulated clock"** whenever time jumps forward across days.
- Record at `1920×1080` (or `1280×720`), dark mode on, slow cursor movements.

---

## Shot-by-Shot Script

| Time | Beat (from `docs/spec.md`) | On Screen | Voiceover |
|---|---|---|---|
| **0:00–0:15** | 1. The problem | Public demo landing page (`#/demo`) showing **Public demo · Simulated**, hero headline, and summary strip (`₦70,500.00` stuck across 3 open simulated cases). | "Imagine you run a POS shop in Nigeria. A customer pays ₦45,000 from Providus Bank to OPay. Your account is debited, the money never arrives, and days later you're still chasing the bank. That's why we built Chaser." |
| **0:15–0:35** | 2. Read alert & confirm | Click **Walk through a full case (`CH-0004`)**. Scroll to **What Chaser read (with proof)** showing extracted fields, confidence scores, and exact source quotes (`Debit Amt: NGN 45,000.00`, `Ref: SIM-NIP-20261215-004`, `To: OPay / ****4821`). | "Chaser starts with a screenshot of the debit alert. Gemini reads the amount, banks, reference, and last four digits — and shows the exact quote for every value. It never asks for a PIN, password, OTP, BVN, or full card number. You check the fields and confirm." |
| **0:35–0:55** | 3. Approve, send & Sprite sleeps | Scroll to the **Letters** section (showing the approved complaint citing CBN CPR 2019 sections 6.2.2 and 6.3.2). Briefly cut to the 5-step flow strip highlighting **Step 3: Sprite sleeps**. | "Next, you approve the complaint letter citing the Central Bank rules and send it from your own email, copying Chaser's inbox. Then the Fly.io Sprite goes straight to sleep. Every API call goes through the Sprites connector gateway — no Gemini or AgentMail key ever lives on the Sprite." |
| **0:55–1:15** | 4. Wake-up on reply or deadline *(caption: **Simulated clock**)* | Scroll through the `CH-0004` timeline (`oldest first`): bank reply with `SIM-TRK-88412`, first-review 3-working-day deadline missed (Mon 21 Dec), second-review request, second-review 2-working-day deadline missed (Thu 24 Dec). Pause on the *"Only the user can close a case"* notice. | "When the bank replies, the AgentMail webhook wakes the sleeping Sprite in seconds. A daily check runs at 7 AM Lagos time to watch the CBN clock — skipping weekends and Nigerian public holidays. Plain code calculates every deadline, never the AI. And Chaser never closes a case on its own — only you confirm the money arrived." |
| **1:15–1:35** | 5. Printable CBN escalation file | Click **Open CBN file**. Scroll smoothly through the **CBN Escalation File: CH-0004** — escalation basis (`Annexure D, J019`), missed deadlines, transfer facts (`•••• 4821`), chronological timeline, full letters, evidence list, and rules relied on. Briefly trigger **Print or save as PDF** preview (crisp black-on-white). | "If the bank still misses its second review, Chaser builds a complete Central Bank escalation file: every date in Lagos time, every letter, every rule section, and every piece of evidence in order. One click prints it cleanly as a PDF or copies it as plain text." |
| **1:35–1:50** | 6. Closing results & disclaimer | Return to `#/demo` showing the **Simulated** summary cards (open cases, money stuck, ready for CBN, returned) and footer disclaimer. Show repo link `github.com/Lodenix/transfer-chaser` and `<LIVE_DEMO_URL>`. | "Every case and figure in this demo is simulated — nothing was auto-closed, and Chaser is not legal advice or a refund promise. Chaser runs on a single Fly.io Sprite with Gemini and AgentMail connectors. Check the live simulated demo and code below." |

---

## Quick Fact Check (Before Publish)

- Case `CH-0004`: Providus Bank → OPay, `₦45,000.00`, `•••• 4821`, ref `SIM-NIP-20261215-004`, tracking `SIM-TRK-88412`.
- All dates (`15 Dec` – `24 Dec 2026`) are ordinary Nigerian working days (no holidays skipped in that window).
- Real Sprite wake-up test verified Dec 30 (`infra/sprite/README.md`): email sent at `17:17:54 UTC` while sleeping, saved at `17:18:09 UTC` (~15 seconds).
- If recording uses a live seeded case instead of `#/demo`, make sure no real personal details appear anywhere.
