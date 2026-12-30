import { nextDeadline } from '../rules/deadlines.js';
import { canTransition } from '../rules/transitions.js';
import type { Case, CaseEvent, CaseStatus, Deadline, ExpiryAction } from '../rules/types.js';

// The daily check, as in docs/contracts/inbox.md. This file only decides what to do. Storage
// applies the steps, so the decision can be tested with fixed dates and no database.

// The draft kinds from docs/contracts/data-model.md that the daily check creates.
type DraftKind = 'follow_up' | 'second_review' | 'cbn_file';

export type TickCase = Case & {
  id: string;
  next_deadline_at: string | null;
  next_deadline_rule: string | null;
};

export type TickStep =
  | { kind: 'record_deadline_passed'; at: string; rule_id: string; due_at: string; text: string }
  | { kind: 'create_draft'; draft: DraftKind; rule_id: string }
  | { kind: 'move_status'; to: CaseStatus }
  | { kind: 'set_next_deadline'; at: string | null; rule_id: string | null };

/** The draft each expiry asks for. A closing window only needs the user told. */
const DRAFT_FOR: Record<ExpiryAction, DraftKind | null> = {
  remind_tracking_number: 'follow_up',
  draft_follow_up: 'follow_up',
  request_second_review: 'second_review',
  prepare_cbn_file: 'cbn_file',
  warn_window_closing: null,
};

const PLAIN: Record<ExpiryAction, string> = {
  remind_tracking_number: 'The bank has not given a tracking number in time.',
  draft_follow_up: 'The bank has not decided in time. A follow-up letter is ready for you.',
  request_second_review: 'You can now ask the bank for a second review.',
  prepare_cbn_file: 'The bank missed its deadline. Your CBN file is ready for you to send.',
  warn_window_closing: 'A window to escalate this case has closed.',
};

/**
 * What the daily check must do for one case at `now`. Never sends anything.
 *
 * Safe to run twice: once `deadline_passed` is recorded at `now`, the rules engine moves on to
 * the next deadline, so a second run finds nothing new and plans no steps.
 */
export function planTick(c: TickCase, events: readonly CaseEvent[], now: Date): TickStep[] {
  if (c.status === 'closed') return [];

  const steps: TickStep[] = [];
  let status = c.status;
  let history = [...events];
  let deadline = nextDeadline(c, history, now);

  if (deadline && Date.parse(deadline.due_at) <= now.getTime()) {
    steps.push(...stepsForPassed(deadline, now));

    if (deadline.on_expiry === 'prepare_cbn_file' && canTransition(c, 'cbn_ready').ok) {
      steps.push({ kind: 'move_status', to: 'cbn_ready' });
      status = 'cbn_ready';
    }

    history = [...history, { type: 'deadline_passed', at: now.toISOString() }];
    deadline = nextDeadline({ ...c, status }, history, now);
  }

  const at = deadline?.due_at ?? null;
  const rule = deadline?.rule_id ?? null;
  if (at !== c.next_deadline_at || rule !== c.next_deadline_rule) {
    steps.push({ kind: 'set_next_deadline', at, rule_id: rule });
  }

  return steps;
}

function stepsForPassed(deadline: Deadline, now: Date): TickStep[] {
  const steps: TickStep[] = [
    {
      kind: 'record_deadline_passed',
      at: now.toISOString(),
      rule_id: deadline.rule_id,
      due_at: deadline.due_at,
      text: `${PLAIN[deadline.on_expiry]} (${deadline.source})`,
    },
  ];
  const draft = DRAFT_FOR[deadline.on_expiry];
  if (draft) steps.push({ kind: 'create_draft', draft, rule_id: deadline.rule_id });
  return steps;
}

/** What storage must offer the daily check. The SQLite version comes with the database (#6). */
export type TickStore = {
  openCases(): Promise<{ case: TickCase; events: CaseEvent[] }[]>;
  /** Applies one case's steps together, or none of them. */
  apply(caseId: string, steps: TickStep[]): Promise<void>;
};

export type TickReport = { checked: number; changed: number; failed: string[] };

/** Runs the daily check over every open case. One case failing does not stop the others. */
export async function runTick(store: TickStore, now: Date): Promise<TickReport> {
  const report: TickReport = { checked: 0, changed: 0, failed: [] };

  for (const { case: c, events } of await store.openCases()) {
    report.checked += 1;
    try {
      const steps = planTick(c, events, now);
      if (steps.length === 0) continue;
      await store.apply(c.id, steps);
      report.changed += 1;
    } catch {
      report.failed.push(c.id);
    }
  }

  return report;
}
