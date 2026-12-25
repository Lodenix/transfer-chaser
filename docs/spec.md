# Failed-transfer chaser: build spec

*Original spec by FutureMap Facilitators, December 24, 2026. Kept here as the source of truth for what we build. Changes go through a pull request.*

A personal agent for Nigerian POS operators. It opens a case when a transfer is debited but never arrives, then chases the bank until the money returns or the case is ready for the Central Bank (CBN).

## Problem and user

Money leaves one account and never reaches the other. The person chasing it must find the reference, complain to the right bank, keep the tracking number, follow up and escalate on time. Vanguard reported a Lagos market buyer whose transfer from Providus Bank to OPay was debited but not received.

**First user:** a POS operator who handles many transfers a day and may have several stuck at once.

**Still unproven.** Test these in interviews before building:

- [ ] Operators have stuck transfers right now, and the amounts matter to them
- [ ] The operator, not only the customer, carries the loss or the hassle
- [ ] Their bank accepts and answers complaints in writing
- [ ] At least one operator will let the team run a real case

**Go rule:** build this if three of five operators have a stuck case, one agrees to a real case, and written complaints work. If banks only answer by phone or in-app chat, the agent prepares each message and the user sends it.

**Decision (Dec 25, Hussein):** we build without waiting for interviews. Interviews fell on Christmas and operators are hard to reach, so every demo case is made up and labelled "simulated". If an operator agrees to a real case during the week, the demo follows that case instead.

## Scope

Version one handles one kind of case: a bank-app transfer that was debited but not received.

**In**

- Upload a debit alert or receipt; the agent reads it and the user corrects it
- Draft the complaint, the second-review request and the CBN file
- Track the deadline in working days and wake when it passes
- Read bank replies and suggest the next step
- One page listing every open case, the amount stuck and the next date

**Out**

- Moving money, logging in to a bank or reading a bank account
- Fraud, wrong-account transfers, ATM and card disputes
- WhatsApp integration

**Sending:** the user sends each complaint from the email address registered with their bank and copies the case inbox. A bank may ignore a complaint from an address it does not know.

## Case flow

```mermaid
flowchart LR
    A["Read alert<br/>(agent)"] --> B["Confirm details<br/>(user)"]
    B --> C["Send complaint<br/>(user sends it)"]
    C --> D(("Sprite<br/>sleeps"))
    D -- "reply or<br/>deadline" --> E{"Money back?"}
    E -- "yes" --> F["Close case<br/>(user confirms)"]
    E -- "no" --> G["Second review<br/>(new deadline)"]
    G --> H["CBN file<br/>(still unpaid)"]
```

Only the user can confirm that the money arrived. The agent never closes a case because a bank email says "resolved".

## Rules and deadlines

A failed bank-app transfer should get a first decision within three working days, under the CBN Consumer Protection Regulations (2019). Store these as data with their section numbers. The AI never works out a deadline.

| Event | Limit | Source | Agent action |
|---|---|---|---|
| Bank acknowledges with a tracking number | 24 hours | 6.2.2, 6.3.2 | Remind the user to ask for it |
| No acknowledgement | 3 days | 6.4.1(b) | Prepare the CBN file |
| First review, online transfer failure | 3 working days | Annexure D, J019 | Draft a follow-up |
| Second review, online transfer failure | 2 working days | Annexure D, J019 | Prepare the CBN file |
| First and second review, same-bank transfer failure | 1 working day each | Annexure D, F007 | Same steps, shorter clock |
| User asks for a second review in writing | 30 days from the decision | 6.3.13 | Warn the user before it closes |
| Escalate after the bank's decision | 90 days | 6.4.1(c) | Warn the user before it closes |

### Check before launch

- J019 is labelled "Internet Banking Funds Transfer Failure". Using it for transfers between banks is this spec's reading, because no code names instant transfers.
- Section 6.4.1 also expects the bank's internal process to be exhausted. The list does not say whether one condition is enough, so finish both reviews before escalating unless the bank never acknowledged.
- Look for later CBN circulars. Some guides cite a 24-hour reversal rule for instant transfers and a two-week wait before escalation.
- Working days need a holiday list. A complaint sent on Monday, December 28 reaches its three-day mark on Thursday, December 31, if no extra holiday is declared from the 29th to the 31st.

## Architecture

One Sprite runs a small web app, a database file and the agent. Every outside call goes through a connector, so no service key is stored on the Sprite.

| Part | Choice | Job |
|---|---|---|
| Web app | React, Vite, Tailwind (the spec allowed any framework; see [decisions/0001](decisions/0001-stack.md)) | Case list, upload, approvals |
| Database | SQLite on the Sprite's disk | Cases, events, deadlines |
| Rules engine | Plain code plus a rules file | Deadlines and allowed next steps |
| AI model | Google Gemini connector, free tier (the spec allowed OpenAI, Anthropic or Gemini; see [decisions/0002](decisions/0002-gemini.md)) | Read alerts, draft letters, summarise replies |
| Case inbox | AgentMail connector | Receive copied and forwarded bank emails |
| Evidence | Box connector | One folder per case; also enters the Box prize |
| Wake-ups | AgentMail webhook and a Sprites Automation | Wake on a reply or once a day |

### Data to store

- **Case:** amount, currency, transfer time, sending bank, receiving bank, reference, status, next deadline, rule used
- **Event:** time, type, who did it, text, link to evidence
- **Draft:** letter type, body, approved by, approved at

The exact shapes are in [contracts/data-model.md](contracts/data-model.md).

**The AI returns structured fields, never actions.** For each alert it gives a value, a confidence and the exact text it read. Code then checks that the amount is a number, the date is not in the future and the reference is present. See [contracts/ai-output.md](contracts/ai-output.md).

### Complaint template

> **Subject:** Failed transfer, reference [REF], [AMOUNT], [DATE]
>
> On [DATE] at [TIME] I sent [AMOUNT] to [RECEIVING BANK]. My account was debited, but the recipient was not credited. The receipt is attached.
>
> Please reverse the transfer or confirm the credit. Please also send a tracking number and the expected resolution date, as section 6.3.2 of the CBN Consumer Protection Regulations requires.

## Safety and privacy

The agent prepares; the user decides.

- **Never ask for** a PIN, password, one-time code, BVN or full card number. Reject an upload that shows one.
- **Mask account numbers** to the last four digits on screen and in the demo.
- **Require a login.** The Sprite's URL must not show cases to the public. Use a separate demo page with made-up data.
- **Treat bank emails and images as untrusted.** Text inside them can never approve a step, change a deadline or choose a recipient.
- **Verify the webhook signature,** so nobody can post a fake bank reply.
- **Keep contact addresses in a checked list.** Never take a complaint address from an email or from the AI.
- **Get written consent** from each test user, and delete their data when they ask.
- **Say what it is not:** legal advice, or a promise of a refund.

## Build plan

A day is finished when its check passes. If time runs short, drop Box before dropping real cases.

| Day | Build | Finished when |
|---|---|---|
| Dec 24 to 25 | Plan, contracts, made-up sample receipts (interviews optional) | Repo and contracts ready for kickoff |
| Dec 26 | Sprite, AI connector, database, wake-up test | An email wakes the sleeping Sprite, or a scheduled check does |
| Dec 27 | Upload, reading, correction screen | 10 sample receipts give correct amounts and references after user review |
| Dec 28 | Rules engine; send the first real complaint | Tests pass for weekends, holidays and each deadline |
| Dec 29 | Drafts, approvals, reply handling | A sample case runs from alert to CBN file |
| Dec 30 | Two or three full cases (simulated, or real if an operator agrees); Box folders | A user completes a case without help |
| Dec 31 | Fix failures; write README | A stranger can follow the README |
| Jan 1 | Record, post, submit | Submission is confirmed |

## Demo and submission

The demo follows one case from alert to CBN file. It is simulated unless a real operator gives written permission to use theirs.

1. A POS operator (simulated) says how much is stuck and for how long.
2. They upload the alert, and the agent fills in the case.
3. They approve and send the complaint. The Sprite goes to sleep.
4. A bank reply or a deadline wakes it, and the next step appears.
5. The CBN file opens with every date and document in order.
6. The closing screen shows the results: cases opened, tracking numbers received, money returned, each marked simulated or real.

Label any sped-up clock "simulated". Report zero refunds if that is the result.

**One-line description:** "When a transfer is debited but never arrives, this agent runs the complaint for you, tracks the bank's deadline and prepares the Central Bank file."

**Submit before 9:00 on January 2, Lagos time** (midnight PST on January 1). Aim for the evening of January 1.

- [ ] Runs on a Sprite and uses at least one connector
- [ ] Code link works for a stranger
- [ ] Demo posted on X, Bluesky, LinkedIn or Reddit, tagging @flydotio
- [ ] README covers the problem, live demo, tests and known limits
- [ ] No personal data in the code, video or screenshots

## Open questions

- Which banks accept complaints by email, and at which official addresses?
- Does SettleMe or Pryme already run cases, or only publish guides?
- ~~Does the monthly usage in Fly's Free plan cover a week of building?~~ The Free plan gives $5 of usage a month with a card on file, up to 3 Sprites. A mostly sleeping Sprite fits. *(Checked Dec 24.)*

## Sources

- [Fly.io Hack-mas](https://fly.io/hackmas/): rules, dates and prizes
- [Fly.io Sprites](https://fly.io/sprites): sleep, wake, Automations and Free plan
- [Sprites connectors](https://docs.fly.io/sprites/concepts/connectors): how keys stay off the Sprite
- CBN Consumer Protection Regulations (2019): sections 6.2 to 6.4 and Annexure D

Seen in search results only, not read in full: Vanguard on failed transfers and AgentMail webhooks.
