# Contracts

These files are the agreements between the parts of Chaser. They let six people build at the same time: each person codes against the contract, using a stub for anything not built yet.

| Contract | Agreed between |
|---|---|
| [data-model.md](data-model.md): cases, events, drafts, statuses | Everyone |
| [api.md](api.md): HTTP routes between the web app and the server | Ibrahim and Salman, Muhammad |
| [ai-output.md](ai-output.md): what the AI functions return | Abdulazeez and Ibrahim |
| [rules.md](rules.md): the rules file and `nextDeadline()` | Jibril and Ibrahim, Hussein |
| [inbox.md](inbox.md): case inbox, webhook and daily wake-up | Hussein and Ibrahim |

## Status

**Draft until the kickoff call on Dec 26, 10:00 Lagos time.** At kickoff we read them together, fix anything wrong, and freeze them. After that:

- A change is its own pull request with the `contract-change` label.
- Every owner who depends on the contract reviews it.
- Code and contract change in the same pull request only when the change is tiny and every affected owner has approved it.

## Conventions used in every contract

- JSON field names are `snake_case`. TypeScript types mirror them in `apps/server/src/contracts/`.
- Times are ISO 8601 strings in UTC, for example `2026-12-28T09:15:00Z`. The web app shows them in `Africa/Lagos`.
- Money is an integer number of kobo: NGN 25,000.00 is `2500000`. Currency is a separate field, `"NGN"` in version one.
- IDs are strings. Case codes shown to people look like `CH-0007`.
- Account numbers are stored and sent only as their last four digits (`"last4": "1234"`).
