# Team, ownership and schedule

Six people build Chaser in parallel. This page says who owns what, which branch each person starts on, and who is waiting on whom. Folder ownership is enforced by [.github/CODEOWNERS](../.github/CODEOWNERS).

## Who builds what

### Hussein Yahaya, lead ([@Al-hussein31](https://github.com/Al-hussein31))

- **Owns:** `infra/`, `apps/server/src/inbox/`, root config, `.github/`
- **Builds:** the Sprite, the OpenRouter, AgentMail and Box connectors, the AgentMail webhook, the daily Sprites Automation, deploys, the submission.
- **First branch:** `hussein/sprite-setup`
- **Finished when:** an email to the case inbox, or the scheduled check, wakes the sleeping Sprite and records an event.
- **Also:** reviews contract changes, merges `dev` into `main`, holds the Fly.io account (the Free plan allows one user, so only Hussein deploys).

### Abdulazeez Shoile, AI ([@shoileazeez](https://github.com/shoileazeez))

- **Owns:** `apps/server/src/ai/`
- **Builds:** the alert reader (image to fields with value, confidence and quote), the letter drafts (complaint, second-review request, CBN file text) and the bank reply summariser.
- **First branch:** `abdulazeez/receipt-reader`
- **Finished when:** 10 sample receipts give correct amounts and references after user review, and every value's quote appears in the source.

### Jibril Qasim, rules engine ([@AbuJulaybeeb](https://github.com/AbuJulaybeeb))

- **Owns:** `apps/server/src/rules/`. He also builds the root tooling on Dec 26; Hussein reviews it, since root config stays Hussein's in CODEOWNERS.
- **Builds first (Dec 26, before 12:00):** the project setup everyone builds on: npm workspaces, strict TypeScript, ESLint, Prettier, Vitest, root scripts, a bare Express server with a health route and an empty web app shell. Branch `jibril/workspace-setup`, issue #3.
- **Then builds:** the CBN rules file with section numbers, the working-day and holiday calendar, and `nextDeadline()`, which says when the next deadline falls and what happens when it passes.
- **First branch:** `jibril/rules-engine`
- **Finished when:** tests pass for weekends, public holidays and every deadline in the table, including the Dec 28 to Dec 31 example in the spec.

### Ibrahim Yusuf, API and data ([@ibrahimyusuf2616-ai](https://github.com/ibrahimyusuf2616-ai))

- **Owns:** `apps/server/` except `ai/`, `rules/` and `inbox/`
- **Builds:** the SQLite schema and migrations, login, file upload, the case, event and draft routes, Box evidence folders, the shared contract types.
- **First branch:** `ibrahim/case-api`
- **Finished when:** every route in [contracts/api.md](contracts/api.md) works against sample data, with tests.

### Salman Sanusi Sani, case screens ([@salmansanusisani](https://github.com/salmansanusisani))

- **Owns:** `apps/web/` except `demo/` and `cbn-file/`
- **Builds:** login, the case list (amount stuck, status, next date), the upload and correction screen, the case timeline, the approve-and-send screen.
- **First branch:** `salman/case-screens`
- **Finished when:** a user can take a sample case from upload to "sent" without help.

### Muhammad Mustapha, demo and story ([@Muhamadmust](https://github.com/Muhamadmust))

- **Owns:** `apps/web/src/demo/`, `apps/web/src/cbn-file/`, `docs/` (except contracts), the README's final pass
- **Builds:** the public demo page with made-up data, the CBN file view (every date and document in order), the demo video script and recording, the submission description.
- **First branch:** `muhammad/demo-page`
- **Finished when:** a stranger understands the story from the demo page and the video alone.

## Who is waiting on whom

| Waiting | On | For | Needed by |
|---|---|---|---|
| Ibrahim, Abdulazeez, Jibril, Salman | Everyone at kickoff | Contracts agreed and frozen | Dec 26, 12:00 |
| Everyone | Jibril | Workspace setup: tooling, scripts, bare server (#3) | Dec 26, 12:00 |
| Salman | Ibrahim | Routes returning sample data | Dec 27 |
| Ibrahim | Abdulazeez | `extractAlert()` returning the contract shape | Dec 27 |
| Ibrahim | Jibril | `nextDeadline()` | Dec 28 |
| Muhammad | Ibrahim | Demo data seed and CBN file route | Dec 29 |
| Everyone | Hussein | Sprite live with connectors | Dec 26, end of day |

Until a dependency lands, build against the contract with a stub that returns sample data. Nobody should be blocked.

## Branches

| Branch | Purpose | Who merges |
|---|---|---|
| `main` | What we deploy to the Sprite and submit | Hussein, from `dev` only |
| `dev` | Integration. Every pull request targets it | Any reviewer, after one approval and green CI |
| `<name>/<task>` | One task by one person | Opened as a pull request into `dev` |

Starting branches exist for each person. When a task is merged, start the next one from fresh `dev`: `hussein/agentmail-webhook`, `jibril/holiday-calendar`, `salman/correction-screen` and so on.

## Daily rhythm (Lagos time)

- **10:00** stand-up, 10 minutes: done yesterday, doing today, blocked on.
- **During the day:** small pull requests into `dev`. Review a teammate's pull request before opening your next one.
- **20:00** integration check: Hussein merges green `dev` into `main` and deploys to the Sprite. Everyone tries the live build for 10 minutes.
- **Midnight to 08:00:** sleep. Tired code costs more time than it saves.

## Key dates

- **Dec 24 to 25:** planning. Demo cases are simulated (decided Dec 25). If you meet a POS operator who will share a real case with written consent, tell Hussein.
- **Dec 26, 10:00:** kickoff call. Agree contracts, then code.
- **Dec 31, 20:00:** feature freeze. Only fixes after this.
- **Jan 1, evening:** record, post, submit. Hard deadline is midnight PST, which is **09:00 on Jan 2 in Lagos**.
