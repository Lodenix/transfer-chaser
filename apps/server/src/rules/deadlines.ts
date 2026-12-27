import { addDays, addHours, addWorkingDays } from './calendar.js';
import rulesFile from './cbn-2019.json' with { type: 'json' };
import type { Case, CaseEvent, Deadline, EventType, Rule } from './types.js';

const rules = rulesFile.rules as Rule[];

// The first event counts, so recording something twice can never push a deadline back.
function firstEventAt(events: CaseEvent[], type: EventType, after = -Infinity): number | null {
  const times = events
    .filter((event) => event.type === type)
    .map((event) => Date.parse(event.at))
    .filter((at) => at > after);
  return times.length > 0 ? Math.min(...times) : null;
}

// A bank email is untrusted, so what it says (or what the AI makes of it) never sets a clock.
// Only its arrival counts, and only inside a review: earlier replies are acknowledgements.
function firstReviewReplyAt(events: CaseEvent[]): number | null {
  for (const reviewStart of ['second_review_requested', 'tracking_number_recorded'] as const) {
    const startedAt = firstEventAt(events, reviewStart);
    if (startedAt === null) continue;
    const repliedAt = firstEventAt(events, 'bank_reply_received', startedAt);
    if (repliedAt !== null) return repliedAt;
  }
  return null;
}

function startOf(rule: Rule, events: CaseEvent[]): number | null {
  return rule.starts_from === 'bank_reply_received'
    ? firstReviewReplyAt(events)
    : firstEventAt(events, rule.starts_from);
}

function dueAt(start: Date, { amount, unit }: Rule['limit']): Date {
  switch (unit) {
    case 'hours':
      return addHours(start, amount);
    case 'days':
      return addDays(start, amount);
    case 'working_days':
      return addWorkingDays(start, amount);
  }
}

function appliesTo(rule: Rule, c: Case): boolean {
  const { status, transfer_type } = rule.applies_to;
  return status === c.status && (transfer_type === undefined || transfer_type === c.transfer_type);
}

/**
 * The deadline that matters for a case at `now`, or null when none applies.
 *
 * A deadline that has passed is returned until a `deadline_passed` event is recorded at or after
 * it, so the daily check can act on it exactly once. If several passed while the Sprite slept,
 * the latest one wins: there is no point asking for a tracking number once the CBN file is due.
 */
export function nextDeadline(c: Case, events: CaseEvent[], now: Date): Deadline | null {
  const handledUntil = Math.max(
    ...events.filter((event) => event.type === 'deadline_passed').map((e) => Date.parse(e.at)),
    -Infinity,
  );

  const open = rules
    .filter((rule) => appliesTo(rule, c))
    .flatMap((rule) => {
      const start = startOf(rule, events);
      return start === null ? [] : [{ rule, due: dueAt(new Date(start), rule.limit) }];
    })
    .filter(({ due }) => due.getTime() > handledUntil)
    .sort((a, b) => a.due.getTime() - b.due.getTime());

  const next = open.findLast(({ due }) => due <= now) ?? open[0];
  if (!next) return null;

  return {
    rule_id: next.rule.id,
    due_at: next.due.toISOString(),
    on_expiry: next.rule.on_expiry,
    source: next.rule.source,
  };
}
