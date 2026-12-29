import { describe, expect, it } from 'vitest';
import rulesFile from './cbn-2019.json' with { type: 'json' };
import { nextDeadline } from './deadlines.js';
import type { Case, CaseEvent, CaseStatus, EventType, TransferType } from './types.js';

const aCase = (status: CaseStatus, transfer_type: TransferType = 'interbank'): Case => ({
  status,
  transfer_type,
  closed_reason: null,
});
const event = (type: EventType, at: string): CaseEvent => ({ type, at });
const at = (time: string) => new Date(time);

const sent = event('complaint_sent', '2026-11-02T09:00:00Z'); // a Monday
const tracked = event('tracking_number_recorded', '2026-11-03T09:00:00Z');
const secondReview = event('second_review_requested', '2026-11-09T09:00:00Z');
const passed = (time: string) => event('deadline_passed', time);

// Each rule once: the case it applies to, and what it must answer before and after it expires.
const cases: [string, Case, CaseEvent[], string, string, string][] = [
  [
    'cpr-6-3-2-acknowledgement',
    aCase('awaiting_ack'),
    [sent],
    '2026-11-03T09:00:00.000Z',
    'remind_tracking_number',
    'sections 6.2.2 and 6.3.2',
  ],
  [
    'cpr-6-4-1-b-no-acknowledgement',
    aCase('awaiting_ack'),
    [sent, passed('2026-11-03T09:00:00Z')],
    '2026-11-05T09:00:00.000Z',
    'prepare_cbn_file',
    'section 6.4.1(b)',
  ],
  [
    'annex-d-j019-first-review',
    aCase('first_review'),
    [sent, tracked],
    '2026-11-06T09:00:00.000Z',
    'draft_follow_up',
    'Annexure D, J019',
  ],
  [
    'annex-d-j019-second-review',
    aCase('second_review'),
    [sent, tracked, secondReview],
    '2026-11-11T09:00:00.000Z',
    'prepare_cbn_file',
    'Annexure D, J019',
  ],
  [
    'annex-d-f007-first-review',
    aCase('first_review', 'same_bank'),
    [sent, tracked],
    '2026-11-04T09:00:00.000Z',
    'draft_follow_up',
    'Annexure D, F007',
  ],
  [
    'annex-d-f007-second-review',
    aCase('second_review', 'same_bank'),
    [sent, tracked, secondReview],
    '2026-11-10T09:00:00.000Z',
    'prepare_cbn_file',
    'Annexure D, F007',
  ],
  [
    'cpr-6-3-13-second-review-request',
    aCase('first_review'),
    [
      sent,
      tracked,
      event('bank_reply_received', '2026-11-05T09:00:00Z'),
      passed('2026-11-06T09:00:00Z'),
    ],
    '2026-12-05T09:00:00.000Z',
    'warn_window_closing',
    'section 6.3.13',
  ],
  [
    'cpr-6-4-1-c-cbn-escalation',
    aCase('cbn_ready'),
    [sent, tracked, secondReview, event('bank_reply_received', '2026-11-10T09:00:00Z')],
    '2027-02-08T09:00:00.000Z',
    'warn_window_closing',
    'section 6.4.1(c)',
  ],
];

describe('every rule', () => {
  it('is covered below', () => {
    expect(cases.map(([id]) => id).sort()).toEqual(rulesFile.rules.map((rule) => rule.id).sort());
  });

  it.each(cases)('%s', (rule_id, c, events, due_at, on_expiry, section) => {
    const deadline = {
      rule_id,
      due_at,
      on_expiry,
      source: `CBN Consumer Protection Regulations 2019, ${section}`,
    };
    const due = at(due_at).getTime();

    expect(nextDeadline(c, events, new Date(due - 1))).toEqual(deadline);
    // Still returned once expired, so the daily check can act on it.
    expect(nextDeadline(c, events, new Date(due))).toEqual(deadline);
    // And never again once the daily check has recorded it.
    const after = nextDeadline(c, [...events, passed(due_at)], new Date(due));
    expect(after?.rule_id).not.toBe(rule_id);
  });
});

describe('nextDeadline', () => {
  it('gives an interbank case three working days, Dec 28 to Dec 31, 2026', () => {
    const events = [event('tracking_number_recorded', '2026-12-28T09:15:00Z')];

    expect(nextDeadline(aCase('first_review'), events, at('2026-12-28T10:00:00Z'))?.due_at).toBe(
      '2026-12-31T09:15:00.000Z',
    );
  });

  it('moves a deadline past Jan 1 and the weekend', () => {
    const events = [event('tracking_number_recorded', '2026-12-31T09:00:00Z')];
    const now = at('2026-12-31T10:00:00Z');

    expect(nextDeadline(aCase('first_review'), events, now)?.due_at).toBe(
      '2027-01-06T09:00:00.000Z',
    );
    expect(nextDeadline(aCase('first_review', 'same_bank'), events, now)?.due_at).toBe(
      '2027-01-04T09:00:00.000Z',
    );
  });

  it('goes straight to the CBN file after 3 days without acknowledgement', () => {
    // No check ran in between, so the 24-hour reminder is out of date too.
    expect(nextDeadline(aCase('awaiting_ack'), [sent], at('2026-11-05T09:00:00Z'))?.on_expiry).toBe(
      'prepare_cbn_file',
    );
  });

  it('answers null when no deadline applies', () => {
    const events = [sent, tracked, secondReview];
    const now = at('2026-11-10T09:00:00Z');

    for (const status of ['needs_review', 'ready_to_send', 'closed'] as const) {
      expect(nextDeadline(aCase(status), events, now)).toBeNull();
    }
    // The event that starts the clock is missing.
    expect(nextDeadline(aCase('awaiting_ack'), [], now)).toBeNull();
    expect(nextDeadline(aCase('cbn_ready'), [sent], now)).toBeNull();
  });

  it('does not let a bank reply cancel or delay the review deadline', () => {
    const now = at('2026-11-04T10:00:00Z');
    const reply = event('bank_reply_received', '2026-11-04T09:00:00Z');

    expect(nextDeadline(aCase('first_review'), [sent, tracked, reply], now)).toEqual(
      nextDeadline(aCase('first_review'), [sent, tracked], now),
    );
  });

  it('counts a window from the first reply, so later emails cannot extend it', () => {
    const events = [
      sent,
      event('bank_reply_received', '2026-11-02T12:00:00Z'), // the acknowledgement
      tracked,
      event('bank_reply_received', '2026-11-05T09:00:00Z'),
      passed('2026-11-06T09:00:00Z'),
      event('bank_reply_received', '2026-11-20T09:00:00Z'),
    ];

    expect(nextDeadline(aCase('first_review'), events, at('2026-11-21T09:00:00Z'))?.due_at).toBe(
      '2026-12-05T09:00:00.000Z',
    );
  });

  it('falls back to the first decision when the second review got no reply', () => {
    const events = [
      sent,
      tracked,
      event('bank_reply_received', '2026-11-05T09:00:00Z'),
      secondReview,
    ];

    expect(nextDeadline(aCase('cbn_ready'), events, at('2026-11-12T09:00:00Z'))?.due_at).toBe(
      '2027-02-03T09:00:00.000Z',
    );
  });

  it('does not restart a clock when the tracking number is recorded again', () => {
    const events = [event('tracking_number_recorded', '2026-11-05T09:00:00Z'), tracked];

    expect(nextDeadline(aCase('first_review'), events, at('2026-11-05T10:00:00Z'))?.due_at).toBe(
      '2026-11-06T09:00:00.000Z',
    );
  });
});
