import { describe, expect, it } from 'vitest';
import { canTransition } from './transitions.js';
import type { Case, CaseStatus } from './types.js';

const open: CaseStatus[] = [
  'needs_review',
  'ready_to_send',
  'awaiting_ack',
  'first_review',
  'second_review',
  'cbn_ready',
];
const all: CaseStatus[] = [...open, 'closed'];

const aCase = (status: CaseStatus, closed_reason: Case['closed_reason'] = null): Case => ({
  status,
  transfer_type: 'interbank',
  closed_reason,
});

describe('canTransition', () => {
  it('allows exactly the moves in the data model, and nothing else', () => {
    const allowed = open.flatMap((from) =>
      all.filter((to) => canTransition(aCase(from), to).ok).map((to) => `${from} > ${to}`),
    );

    expect(allowed).toEqual([
      'needs_review > ready_to_send',
      'ready_to_send > awaiting_ack',
      'awaiting_ack > first_review',
      'awaiting_ack > cbn_ready',
      'first_review > second_review',
      'second_review > cbn_ready',
    ]);
  });

  it.each(open)('lets the user close a case from %s', (status) => {
    expect(canTransition(aCase(status, 'credited'), 'closed')).toEqual({ ok: true });
    expect(canTransition(aCase(status, 'withdrawn'), 'closed')).toEqual({ ok: true });
  });

  it.each(open)('refuses a close from %s without the user, as from a bank reply', (status) => {
    expect(canTransition(aCase(status), 'closed')).toEqual({
      ok: false,
      reason: 'Only you can close a case. Confirm the money arrived, or withdraw the case.',
    });
  });

  it.each(all)('refuses to move a closed case to %s', (to) => {
    expect(canTransition(aCase('closed', 'credited'), to)).toEqual({
      ok: false,
      reason: 'This case is closed. Open a new case for a new problem.',
    });
  });

  it('says which move was refused', () => {
    expect(canTransition(aCase('needs_review'), 'cbn_ready')).toEqual({
      ok: false,
      reason: 'A case cannot move from needs_review to cbn_ready.',
    });
  });
});
