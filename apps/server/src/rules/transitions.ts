import type { Case, CaseStatus } from './types.js';

// The state machine in docs/contracts/data-model.md. Closing has its own check below.
const nextStatuses: Record<CaseStatus, readonly CaseStatus[]> = {
  needs_review: ['ready_to_send'],
  ready_to_send: ['awaiting_ack'],
  awaiting_ack: ['first_review', 'cbn_ready'],
  first_review: ['second_review'],
  second_review: ['cbn_ready'],
  cbn_ready: [],
  closed: [],
};

/**
 * Whether a case may move to `to`, and why not.
 *
 * To close a case, pass it with the `closed_reason` the user chose. Only the confirm-credit and
 * withdraw routes have one, so a bank reply or the daily check is always refused.
 */
export function canTransition(
  c: Case,
  to: CaseStatus,
): { ok: true } | { ok: false; reason: string } {
  if (c.status === 'closed') {
    return { ok: false, reason: 'This case is closed. Open a new case for a new problem.' };
  }
  if (to === 'closed') {
    return c.closed_reason === null
      ? {
          ok: false,
          reason: 'Only you can close a case. Confirm the money arrived, or withdraw the case.',
        }
      : { ok: true };
  }
  if (!nextStatuses[c.status].includes(to)) {
    return { ok: false, reason: `A case cannot move from ${c.status} to ${to}.` };
  }
  return { ok: true };
}
