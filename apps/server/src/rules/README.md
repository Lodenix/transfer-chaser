# rules

CBN deadlines, working days and holidays. Plain TypeScript, no AI, no network, no system clock. **Owner:** Jibril ([@AbuJulaybeeb](https://github.com/AbuJulaybeeb)).

Contract: [docs/contracts/rules.md](../../../../docs/contracts/rules.md).

| File | What it holds |
|---|---|
| `cbn-2019.json` | Every deadline, with its section number |
| `holidays-ng.json` | Public holidays for 2026 and 2027, with sources |
| `deadlines.ts` | `nextDeadline()` |
| `transitions.ts` | `canTransition()` |
| `calendar.ts` | `addWorkingDays()` |

## Using it

- **Daily check:** `nextDeadline()` keeps returning a deadline that has passed until a `deadline_passed` event is recorded at or after it. Record the event, then ask again for the next one.
- **Closing a case:** pass the case with the `closed_reason` the user chose: `canTransition({ ...c, closed_reason: 'credited' }, 'closed')`. Without a reason it is refused.
- **Bank replies:** a reply never cancels or delays a review deadline. The 30 and 90 day windows count from the first reply in a review, because no event marks a bank decision yet.

## Holidays

The Ministry of Interior declares each holiday a few days before. Entries marked `expected` come from a published calendar, and Eid dates can move with the moon. When a holiday is declared, set its date, change it to `declared` and link the announcement. If a holiday falls on a weekend, add the weekday declared in its place.
