# Rules engine

Code in `apps/server/src/rules/`. Owner: Jibril. Called by the server (Ibrahim) and the daily check (Hussein).

The rules engine is plain TypeScript with no AI and no network. Given a case and the time, it says what the next deadline is, which rule sets it, and what happens when it passes.

## The rules file

`apps/server/src/rules/cbn-2019.json`. Each rule cites its source so a reviewer can check it.

```json
{
  "version": "cbn-cpr-2019",
  "rules": [
    {
      "id": "annex-d-j019-first-review",
      "applies_to": { "status": "first_review", "transfer_type": "interbank" },
      "limit": { "amount": 3, "unit": "working_days" },
      "starts_from": "tracking_number_recorded",
      "on_expiry": "draft_follow_up",
      "source": "CBN Consumer Protection Regulations 2019, Annexure D, J019",
      "note": "J019 is Internet Banking Funds Transfer Failure; applied to interbank app transfers by our reading."
    }
  ]
}
```

- `unit` is `hours`, `days` or `working_days`.
- `warn_before` is optional, with the same shape as `limit`. A rule with it warns the user that long before the window closes. The 30-day rule (6.3.13) warns 7 days before, and the 90-day rule (6.4.1(c)) warns 14 days before.
- The 30-day and 90-day rules start from `bank_decision_recorded`, the date the user confirms. If several are recorded, the latest one in the current review counts.
- `on_expiry` is one of `remind_tracking_number`, `draft_follow_up`, `request_second_review`, `prepare_cbn_file`, `warn_window_closing`.
- Every row of the table in [docs/spec.md](../spec.md#rules-and-deadlines) becomes one rule.

## The holiday calendar

`apps/server/src/rules/holidays-ng.json`: Nigerian public holidays for 2026 and 2027, each with the source it was checked against. Saturdays and Sundays are never working days. A holiday declared at short notice is added by pull request.

## Functions

```ts
type Deadline = {
  rule_id: RuleId;
  due_at: string;      // ISO time in UTC
  on_expiry: ExpiryAction;
  source: string;      // shown to the user
  warn_at: string | null; // ISO time in UTC; null when the rule has no warn_before
};

// The next deadline for a case, or null when none applies (needs_review, closed).
function nextDeadline(c: Case, events: CaseEvent[], now: Date): Deadline | null;

// Whether a status change is allowed, and why not.
function canTransition(c: Case, to: CaseStatus): { ok: true } | { ok: false; reason: string };

// Working days between two dates, skipping weekends and holidays.
function addWorkingDays(from: Date, days: number): Date;
```

`now` is always passed in. Nothing in this folder reads the system clock.

## Required tests

- Every rule in the file, with its happy path and expiry.
- A complaint sent Monday Dec 28, 2026 reaches three working days on Thursday Dec 31, 2026.
- A deadline that falls across a weekend, and across Jan 1.
- Same-bank (F007) cases use the one-working-day clock.
- No acknowledgement after 3 days leads to `prepare_cbn_file`.
- The 30-day and 90-day rules start from `bank_decision_recorded`, not from any bank reply, and give `warn_at` 7 and 14 days before `due_at`.
- `canTransition` allows `closed` from every open status, including `needs_review` and `ready_to_send`, when the user confirms the credit or withdraws.
- `canTransition` refuses `closed` from a bank reply or the daily check, and refuses any move out of `closed`.
