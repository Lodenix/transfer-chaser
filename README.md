<p align="center">
  <img src="assets/banner.svg" alt="Chaser: when a transfer is debited but never arrives, Chaser chases the bank for you" width="100%">
</p>

<p align="center">
  <a href="https://fly.io/hackmas/"><img alt="Fly.io Hack-mas 2026" src="https://img.shields.io/badge/Fly.io-Hack--mas_2026-7c3aed?style=flat-square"></a>
  <a href="https://fly.io/sprites"><img alt="Runs on a Sprite" src="https://img.shields.io/badge/runs_on-Fly_Sprites-22c55e?style=flat-square"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Status" src="https://img.shields.io/badge/status-planning,_code_starts_Dec_26-f59e0b?style=flat-square">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-737373?style=flat-square"></a>
</p>

<p align="center">
  <b>A personal agent for Nigerian POS operators.</b><br>
  When a transfer is debited but never arrives, Chaser runs the complaint for you,<br>
  tracks the bank's deadline and prepares the Central Bank file.
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#team">Team</a> ·
  <a href="docs/spec.md">Full spec</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

---

## The problem

Money leaves one account and never reaches the other. The person chasing it has to find the reference, complain to the right bank, keep the tracking number, follow up on time and escalate when the bank goes quiet. Most people give up, or never learn that the bank has a legal deadline to answer.

A POS operator handles dozens of transfers a day and can have several stuck at once. Every stuck transfer is a customer standing at the counter, asking where their money is.

## What Chaser does

| | |
|---|---|
| **Reads the alert** | Upload a debit alert or receipt. Chaser reads the amount, banks, time and reference, and shows exactly where it read each one. You correct anything it got wrong. |
| **Writes the complaint** | Drafts the complaint, the second-review request and the CBN escalation file, citing the right section of the CBN Consumer Protection Regulations (2019). |
| **Watches the clock** | Tracks each deadline in working days, holidays included, and wakes up when one passes. |
| **Reads the bank's reply** | Bank replies copied to the case inbox are summarised, and Chaser suggests the next step. |
| **Shows every case** | One page lists every open case, the amount stuck and the next date that matters. |

**What it will never do:** move money, log in to a bank, read a bank account, or close a case because a bank email says "resolved". Only you can confirm the money arrived. Chaser prepares; you decide.

## How it works

```mermaid
flowchart LR
    A["Read alert<br/>(agent)"] --> B["Confirm details<br/>(you)"]
    B --> C["Send complaint<br/>(you send it)"]
    C --> D(("Sprite sleeps"))
    D -- "reply or<br/>deadline" --> E{"Money back?"}
    E -- "yes" --> F["Close case<br/>(you confirm)"]
    E -- "no" --> G["Second review<br/>(new deadline)"]
    G --> H["CBN file<br/>(still unpaid)"]
```

The agent spends most of its life asleep. A bank reply landing in the case inbox, or the daily deadline check, wakes the Sprite, moves the case forward and lets it sleep again.

### The deadlines it follows

Deadlines live in a rules file with their section numbers. **The AI never works out a deadline.**

| Event | Limit | Source | What Chaser does |
|---|---|---|---|
| Bank acknowledges with a tracking number | 24 hours | 6.2.2, 6.3.2 | Reminds you to ask for it |
| No acknowledgement at all | 3 days | 6.4.1(b) | Prepares the CBN file |
| First review, online transfer failure | 3 working days | Annexure D, J019 | Drafts a follow-up |
| Second review, online transfer failure | 2 working days | Annexure D, J019 | Prepares the CBN file |
| Same-bank transfer failure | 1 working day each | Annexure D, F007 | Same steps, shorter clock |
| You ask for a second review in writing | 30 days from the decision | 6.3.13 | Warns you before it closes |
| Escalate after the bank's decision | 90 days | 6.4.1(c) | Warns you before it closes |

See [docs/spec.md](docs/spec.md#rules-and-deadlines) for the readings we still need to confirm before launch.

## Architecture

One Sprite runs a small web app, a SQLite database file and the agent. Every outside call goes through a Sprites connector, so **no service key is ever stored on the Sprite**.

```mermaid
flowchart TB
    subgraph Sprite["Fly.io Sprite"]
        WEB[Web app<br/>React + Tailwind]
        API[API server<br/>Node + Express]
        RULES[Rules engine<br/>rules file]
        DB[(SQLite)]
        WEB --> API
        API --> RULES
        API --> DB
    end
    subgraph Gateway["Connector gateway (holds keys)"]
        LLM[Gemini<br/>AI model]
        MAIL[AgentMail<br/>inbox]
        BOX[Box<br/>evidence]
    end
    API --> LLM
    API --> MAIL
    API --> BOX
    MAIL -. "wakes Sprite" .-> API
    CRON["Daily check<br/>(Automation)"] -. "wakes" .-> API
    USER(["POS operator"]) --> WEB
    USER -- "emails complaint" --> BANK(["Bank"])
    BANK -- "reply" --> MAIL
```

| Part | Choice | Job |
|---|---|---|
| Web app | React, Vite, Tailwind | Case list, upload, correction, approvals |
| API server | Node 22, Express, TypeScript | Cases, events, drafts, login, webhooks |
| Database | SQLite on the Sprite's disk | Cases, events, deadlines |
| Rules engine | Plain TypeScript plus a JSON rules file | Deadlines and allowed next steps |
| AI model | Google Gemini connector, free tier (model chosen in config) | Read alerts, draft letters, summarise replies |
| Case inbox | AgentMail connector | Receive copied and forwarded bank emails |
| Evidence | Box connector | One folder per case |
| Wake-ups | AgentMail webhook, Sprites Automation | Wake on a reply, or once a day |

Data shapes and API routes are fixed in [docs/contracts](docs/contracts/). Why we chose this stack: [docs/decisions/0001-stack.md](docs/decisions/0001-stack.md).

## Safety and privacy

- Never asks for a PIN, password, one-time code, BVN or full card number, and rejects an upload that shows one.
- Masks account numbers to the last four digits, on screen and in the demo.
- Requires a login. Cases are never public; the public demo page uses made-up data.
- Treats bank emails and images as untrusted. Text inside them can never approve a step, change a deadline or choose a recipient.
- Verifies the inbox webhook signature, so nobody can post a fake bank reply.
- Takes complaint addresses only from a checked list, never from an email or from the AI.
- Not legal advice, and not a promise of a refund.

## Getting started

> [!NOTE]
> Hack-mas rules say the project must be built during the event. This repository holds the plan, contracts and team rules written on Dec 24 to 25. **Application code starts on December 26, 2026.** The commands below will work once the first code lands.

**Requirements:** Node 22 or later, npm 10, and a Fly.io account for deploys.

```bash
git clone https://github.com/Lodenix/transfer-chaser.git
cd transfer-chaser
npm install
cp .env.example .env    # local development only; on the Sprite, connectors hold the keys
npm run dev             # API on :3000, web app on :5173
npm test
```

Deploying to the Sprite is described in [infra/sprite](infra/sprite/README.md).

## Repository layout

```text
transfer-chaser/
├── apps/
│   ├── server/          API, database, uploads, login       (Ibrahim)
│   │   └── src/
│   │       ├── ai/      alert reader, letter drafts, reply summaries  (Abdulazeez)
│   │       ├── rules/   CBN deadlines, working days, holidays          (Jibril)
│   │       └── inbox/   AgentMail webhook and daily wake-up            (Hussein)
│   └── web/             case list, upload, approvals          (Salman)
│       └── src/
│           ├── demo/      public demo page with made-up data  (Muhammad)
│           └── cbn-file/  CBN escalation file view            (Muhammad)
├── infra/sprite/        Sprite setup, connectors, deploy      (Hussein)
├── docs/
│   ├── spec.md          the full build spec
│   ├── team.md          who builds what, branches, schedule
│   ├── contracts/       data model, API, AI output, rules file
│   └── decisions/       why we chose what we chose
├── AGENTS.md            rules for AI coding agents
└── CONTRIBUTING.md      branches, commits, pull requests
```

## Team

Built by [Lodenix](https://lodenix.dev), six engineers shipping together.

<table>
  <tr>
    <td align="center" width="16%"><a href="https://github.com/Al-hussein31"><img src="https://github.com/Al-hussein31.png?size=120" width="72" alt=""><br><b>Hussein Yahaya</b></a><br><sub>Lead · Sprite and inbox</sub></td>
    <td align="center" width="16%"><a href="https://github.com/shoileazeez"><img src="https://github.com/shoileazeez.png?size=120" width="72" alt=""><br><b>Abdulazeez Shoile</b></a><br><sub>AI reading and drafts</sub></td>
    <td align="center" width="16%"><a href="https://github.com/AbuJulaybeeb"><img src="https://github.com/AbuJulaybeeb.png?size=120" width="72" alt=""><br><b>Jibril Qasim</b></a><br><sub>Rules engine</sub></td>
    <td align="center" width="16%"><a href="https://github.com/ibrahimyusuf2616-ai"><img src="https://github.com/ibrahimyusuf2616-ai.png?size=120" width="72" alt=""><br><b>Ibrahim Yusuf</b></a><br><sub>API and data</sub></td>
    <td align="center" width="16%"><a href="https://github.com/salmansanusisani"><img src="https://github.com/salmansanusisani.png?size=120" width="72" alt=""><br><b>Salman Sanusi Sani</b></a><br><sub>Case screens</sub></td>
    <td align="center" width="16%"><a href="https://github.com/Muhamadmust"><img src="https://github.com/Muhamadmust.png?size=120" width="72" alt=""><br><b>Muhammad Mustapha</b></a><br><sub>Demo, CBN file, video</sub></td>
  </tr>
</table>

Who owns which folder, which branch each person starts on and who is waiting on whom: [docs/team.md](docs/team.md).

## How we work

- `main` is what we submit and deploy. Only the lead merges into it.
- `dev` is where everyone's work comes together. Every change reaches it through a reviewed pull request.
- Each person works on branches named `<name>/<task>`, for example `jibril/rules-engine`.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org): `feat(rules): add working-day calendar`.

The full workflow is in [CONTRIBUTING.md](CONTRIBUTING.md). If you code with an AI agent, it reads [AGENTS.md](AGENTS.md) first.

## Build plan

A day is finished when its check passes. If time runs short, we drop Box before we drop real cases.

- [x] **Dec 24 to 25:** plan, contracts, team rules. Demo cases are simulated; a real case is a bonus if an operator agrees.
- [ ] **Dec 26:** Sprite, AI connector, database, wake-up test. *Done when an email or a scheduled check wakes the sleeping Sprite.*
- [ ] **Dec 27:** upload, reading, correction screen. *Done when 10 sample receipts give correct amounts and references after review.*
- [ ] **Dec 28:** rules engine; send the first real complaint. *Done when tests pass for weekends, holidays and each deadline.*
- [ ] **Dec 29:** drafts, approvals, reply handling. *Done when a sample case runs from alert to CBN file.*
- [ ] **Dec 30:** two or three full cases (simulated, or real with consent); Box folders. *Done when a user completes a case without help.*
- [ ] **Dec 31:** fix failures; finish this README. *Done when a stranger can follow it.*
- [ ] **Jan 1:** record, post, submit. *Deadline: midnight PST, which is 9:00 on Jan 2 in Lagos.*

## Hackathon

Built for [Fly.io Hack-mas 2026](https://fly.io/hackmas/), December 26, 2026 to January 1, 2027. Chaser runs on a Fly.io Sprite and uses the Gemini, AgentMail and Box connectors. All application code is written during the event. Libraries and AI coding tools we use are listed under Acknowledgements as they are added.

## Acknowledgements

- [CBN Consumer Protection Regulations, 2019](https://www.cbn.gov.ng/) for the deadlines Chaser enforces.
- [Fly.io Sprites](https://fly.io/sprites) and its connector gateway.
- [Google Gemini API](https://ai.google.dev) for reading alerts and drafting letters.
- Original build spec: FutureMap Facilitators, December 24, 2026.

## License

[MIT](LICENSE) © 2026 Lodenix

<p align="center">
  <a href="https://lodenix.dev"><img src="assets/lodenix-logo.jpeg" alt="Lodenix" width="56"></a><br>
  <sub>Made in Nigeria by <a href="https://lodenix.dev">Lodenix</a></sub>
</p>
