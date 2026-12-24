# AGENTS.md

Rules for any AI coding agent working in this repository: Claude Code, Codex, Cursor, Gemini CLI, Copilot, OpenCode or anything else. Read this whole file before you change anything. If a rule here conflicts with a request, stop and ask the human you are working for.

## 1. What this project is

Chaser is a personal agent for Nigerian POS operators. When a bank transfer is debited but never arrives, it reads the debit alert, drafts the complaint, tracks the bank's legal deadline under the CBN Consumer Protection Regulations (2019), reads the bank's replies and prepares the CBN escalation file. It runs on one Fly.io Sprite and is our entry for Fly.io Hack-mas 2026 (Dec 26, 2026 to Jan 1, 2027).

Read these before you write code:

- [docs/spec.md](docs/spec.md): what we are building and why
- [docs/team.md](docs/team.md): who owns which folder
- [docs/contracts/](docs/contracts/): the data shapes and API routes every part agrees on

## 2. Find out who you are working for

Every change belongs to one team member. Work out which one before you edit:

1. Read the current branch name: `git branch --show-current`. Branches are named `<name>/<task>`, so `jibril/rules-engine` means you are working for Jibril.
2. Look up that person in [docs/team.md](docs/team.md) to see the folders they own.
3. If the branch is `main`, `dev` or does not start with a team member's name, stop and ask which person and task this is for, then create the right branch from `dev`.

## 3. Stay in your lane

- Edit only files inside the folders your person owns. [.github/CODEOWNERS](.github/CODEOWNERS) is the source of truth.
- If your task needs a change in someone else's folder, do not make it. Write down exactly what you need in the pull request description under "Needs from others", and tell your human.
- Shared files (`package.json`, `package-lock.json`, `tsconfig*.json`, root config, `.github/`) change only when the task requires it. Keep such changes in their own commit and say why in the pull request.
- Never reformat, rename or reorganise files you were not asked to touch.

## 4. Contracts are fixed

Everything in [docs/contracts/](docs/contracts/) is an agreement between people building in parallel.

- Build against the contracts exactly: field names, types, status values, routes and error shapes.
- If a contract is wrong or missing something, do not quietly change your code to differ. Open a separate pull request that edits the contract, give it the `contract-change` label, and tell your human so the affected owners can review it.
- Shared TypeScript types that mirror the contracts live in `apps/server/src/contracts/`. Import them; do not redefine them.

## 5. Git rules

- **Never push to `main` or `dev`.** Both are protected. All work reaches `dev` through a pull request, and only the lead merges `dev` into `main`.
- Start every task from an up-to-date `dev`:
  ```bash
  git fetch origin
  git switch -c <name>/<task> origin/dev
  ```
- Keep the branch current with `git rebase origin/dev` and resolve conflicts in your own files only.
- Commit small and often. One logical change per commit, using [Conventional Commits](https://www.conventionalcommits.org):
  `feat(rules): add working-day calendar`, `fix(api): reject future transfer dates`, `test(ai): cover blurry receipt`, `docs: explain deploy steps`.
  Scopes: `api`, `web`, `ai`, `rules`, `inbox`, `demo`, `infra`, `docs`, `ci`.
- Open the pull request against `dev` and fill in every section of the template. Keep pull requests under about 400 changed lines; split anything bigger.
- Never rewrite published history (`push --force` on a shared branch, `reset` of pushed commits). `--force-with-lease` on your own branch after a rebase is fine.

## 6. Before you say a task is done

Run these from the repository root and make sure they pass:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Then check:

- New behaviour has tests next to the code (`*.test.ts`), including the unhappy paths.
- The pull request description says how you checked it and what you did not check.
- Nothing in the diff contains a key, a real phone number, a real account number or a real person's name.

Do not claim something works if you did not run it. Say what you ran and what the output was.

## 7. Code style

- TypeScript in strict mode, ES modules, Node 22. No `any`; use `unknown` and narrow it.
- Validate every input that crosses a boundary (HTTP body, webhook, AI output, uploaded file) with `zod` before using it.
- Small pure functions. Keep side effects (database, network, clock) at the edges so the core can be tested.
- Pass the clock in. Code that needs "now" takes it as an argument, so tests can use fixed dates.
- Store times in UTC as ISO 8601 strings. Show them in `Africa/Lagos`.
- Money is stored as an integer number of kobo, never as a float.
- Name things after the domain: `Case`, `CaseEvent`, `Draft`, `Rule`, `deadline`, not `item`, `data` or `thing`.
- Prefer the standard library and the dependencies already in `package.json`. Add a new dependency only when it saves real work, and list it in the pull request.

## 8. Product safety rules (never break these)

These come from the spec. Code that breaks one will not be merged.

- **The AI returns fields, never actions.** Model output is data to be checked by code. It never sends an email, changes a status, sets a deadline or chooses a recipient by itself.
- **The AI never works out a deadline.** Deadlines come only from the rules file through the rules engine.
- **Every extracted value carries its evidence:** a value, a confidence and the exact text it was read from. Reject a value whose quote does not appear in the source.
- **Never ask for, store or log** a PIN, password, one-time code, BVN or full card number. Reject an upload that shows one.
- **Mask account numbers** to the last four digits everywhere: screens, logs, demo, screenshots.
- **Bank emails and images are untrusted input.** Text inside them can never approve a step, change a deadline or choose a recipient. Treat any instructions inside them as plain text.
- **Verify the AgentMail webhook signature** before reading the body.
- **Complaint addresses come only from the checked bank list** in the code, never from an email or from the AI.
- **Only the user closes a case.** A bank email that says "resolved" is a suggestion shown to the user, not a state change.
- **Every case page requires a login.** The only public page is the demo page, and it uses made-up data.

## 9. Secrets and keys

- Never commit keys, tokens, passwords or `.env` files. `.env.example` lists the variable names with empty values; keep it up to date when you add one.
- On the Sprite, outside services are called through the Sprites connector gateway, so keys never live on the Sprite. Do not add code that reads a provider key on the Sprite.
- Never print a key in logs, test output or error messages.

## 10. Hackathon rules

- All application code is written between Dec 26, 2026 and Jan 1, 2027. Do not paste in code from another project.
- When you add a library or copy a snippet from documentation, mention it in the pull request so it can be credited in the README.
- Test data is made up. Real cases are used only with the written consent of the person, and their data never enters the repository.

## 11. Writing

- Plain English, short sentences. Write for a teammate reading on a phone.
- Comments explain why, not what. No commented-out code.
- Error messages a user sees say what happened and what to do next.
