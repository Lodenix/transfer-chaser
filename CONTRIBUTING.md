# Contributing to Chaser

This is how the six of us work together without stepping on each other. It takes five minutes to read and saves hours of merge conflicts. If you code with an AI agent, it follows [AGENTS.md](AGENTS.md), which says the same things in more detail.

## The short version

1. Pick up an issue assigned to you, or agree a task at stand-up.
2. Branch from `dev` as `<your-name>/<task>`.
3. Commit small, using Conventional Commits.
4. Open a pull request into `dev`, fill in the template, ask one teammate to review.
5. Merge when it is approved and CI is green. Delete the branch.

## Branches

```text
main            protected · deployed to the Sprite · submitted
 └── dev        protected · integration · every PR targets this
      ├── hussein/sprite-setup
      ├── abdulazeez/receipt-reader
      ├── jibril/rules-engine
      ├── ibrahim/case-api
      ├── salman/case-screens
      └── muhammad/demo-page
```

- Name branches `<name>/<short-task>` in lowercase with hyphens: `ibrahim/upload-route`, `salman/fix-case-list-sort`.
- Your name is your first name as it appears in [docs/team.md](docs/team.md).
- One task per branch. When it is merged, delete it and start the next from fresh `dev`.

```bash
git fetch origin
git switch -c jibril/holiday-calendar origin/dev
# ...work...
git fetch origin && git rebase origin/dev
git push -u origin jibril/holiday-calendar
gh pr create --base dev --fill
```

## Commits

We use [Conventional Commits](https://www.conventionalcommits.org):

```text
<type>(<scope>): <what changed, in the present tense>
```

| Type | Use for |
|---|---|
| `feat` | New behaviour a user or teammate can see |
| `fix` | A bug fix |
| `test` | Tests only |
| `refactor` | Code change with no change in behaviour |
| `docs` | Documentation only |
| `chore` | Tooling, dependencies, config |
| `ci` | GitHub Actions |

Scopes: `api`, `web`, `ai`, `rules`, `inbox`, `demo`, `infra`, `docs`, `ci`.

Good: `feat(rules): count working days across public holidays`
Not good: `update`, `fixed stuff`, `wip`

## Pull requests

- Target `dev`. Never open a pull request into `main` unless you are the lead releasing `dev`.
- Keep it small: under about 400 changed lines. Two small pull requests get reviewed faster than one big one.
- Fill in every section of the template, especially **How I checked it** and **Needs from others**.
- Add the label for your area (`area: rules`, `area: web`...). Add `contract-change` if you touched `docs/contracts/`.
- Title the pull request like a commit: `feat(api): add case upload route`.
- We squash-merge, so the pull request title becomes the commit on `dev`.

### Reviewing

- Review within a few hours. A waiting pull request blocks a teammate.
- Check that it does what the description says, has tests, stays inside the author's folders and follows the safety rules in [AGENTS.md](AGENTS.md#8-product-safety-rules-never-break-these).
- Approve, or leave specific comments. "Looks good" without reading is not a review.

## Contracts

[docs/contracts/](docs/contracts/) holds the agreements between parts: data model, API routes, AI output and rules file. Change them only through their own pull request with the `contract-change` label, and tag every owner who depends on them.

## Definition of done

- [ ] `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] New behaviour has tests, including the unhappy paths
- [ ] No keys, real phone numbers, real account numbers or real names in the diff
- [ ] Account numbers are masked to the last four digits anywhere they are shown
- [ ] The pull request says how you checked it

## Getting help

Ask in the team chat with the branch name and what you tried. If you are blocked on someone else's part, build against the contract with a stub and keep moving.
