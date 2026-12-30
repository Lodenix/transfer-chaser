import { describe, expect, it } from 'vitest';
import type { CaseEvent, EventType } from '../rules/types.js';
import { planTick, runTick, type TickCase, type TickStep, type TickStore } from './tick.js';

const event = (type: EventType, at: string): CaseEvent => ({ type, at });
const sent = event('complaint_sent', '2026-11-02T09:00:00Z'); // a Monday

const awaitingAck: TickCase = {
  id: 'case-1',
  status: 'awaiting_ack',
  transfer_type: 'interbank',
  closed_reason: null,
  next_deadline_at: '2026-11-03T09:00:00.000Z',
  next_deadline_rule: 'cpr-6-3-2-acknowledgement',
};

// What storage would do with the steps, so a second run can be checked.
function applied(c: TickCase, events: CaseEvent[], steps: TickStep[]) {
  let next = { ...c };
  const history = [...events];
  for (const step of steps) {
    if (step.kind === 'record_deadline_passed') history.push(event('deadline_passed', step.at));
    if (step.kind === 'move_status') next = { ...next, status: step.to };
    if (step.kind === 'set_next_deadline') {
      next = { ...next, next_deadline_at: step.at, next_deadline_rule: step.rule_id };
    }
  }
  return { c: next, events: history };
}

describe('planTick', () => {
  it('does nothing before the deadline when the case already shows it', () => {
    expect(planTick(awaitingAck, [sent], new Date('2026-11-02T20:00:00Z'))).toEqual([]);
  });

  it('fills in next_deadline_at when it is out of date', () => {
    const stale = { ...awaitingAck, next_deadline_at: null, next_deadline_rule: null };

    expect(planTick(stale, [sent], new Date('2026-11-02T20:00:00Z'))).toEqual([
      {
        kind: 'set_next_deadline',
        at: '2026-11-03T09:00:00.000Z',
        rule_id: 'cpr-6-3-2-acknowledgement',
      },
    ]);
  });

  it('after 24 hours with no tracking number: records it, drafts a follow-up, sets the next deadline', () => {
    const now = new Date('2026-11-03T10:00:00Z');

    expect(planTick(awaitingAck, [sent], now)).toEqual([
      {
        kind: 'record_deadline_passed',
        at: '2026-11-03T10:00:00.000Z',
        rule_id: 'cpr-6-3-2-acknowledgement',
        due_at: '2026-11-03T09:00:00.000Z',
        text: 'The bank has not given a tracking number in time. (CBN Consumer Protection Regulations 2019, sections 6.2.2 and 6.3.2)',
      },
      { kind: 'create_draft', draft: 'follow_up', rule_id: 'cpr-6-3-2-acknowledgement' },
      {
        kind: 'set_next_deadline',
        at: '2026-11-05T09:00:00.000Z',
        rule_id: 'cpr-6-4-1-b-no-acknowledgement',
      },
    ]);
  });

  it('is safe to run twice', () => {
    const now = new Date('2026-11-03T10:00:00Z');
    const after = applied(awaitingAck, [sent], planTick(awaitingAck, [sent], now));

    expect(planTick(after.c, after.events, now)).toEqual([]);
    expect(planTick(after.c, after.events, new Date('2026-11-04T07:00:00Z'))).toEqual([]);
  });

  it('after 3 days with no acknowledgement: prepares the CBN file and moves to cbn_ready', () => {
    const events = [sent, event('deadline_passed', '2026-11-03T10:00:00Z')];
    const c = {
      ...awaitingAck,
      next_deadline_at: '2026-11-05T09:00:00.000Z',
      next_deadline_rule: 'cpr-6-4-1-b-no-acknowledgement',
    };

    const steps = planTick(c, events, new Date('2026-11-05T09:30:00Z'));

    expect(steps.map((s) => s.kind)).toEqual([
      'record_deadline_passed',
      'create_draft',
      'move_status',
      'set_next_deadline',
    ]);
    expect(steps).toContainEqual({ kind: 'move_status', to: 'cbn_ready' });
    expect(steps).toContainEqual({
      kind: 'create_draft',
      draft: 'cbn_file',
      rule_id: 'cpr-6-4-1-b-no-acknowledgement',
    });
    expect(steps.at(-1)).toEqual({ kind: 'set_next_deadline', at: null, rule_id: null });
  });

  it('acts once on the latest deadline when the Sprite slept through two', () => {
    const steps = planTick(awaitingAck, [sent], new Date('2026-11-09T07:00:00Z'));

    expect(steps.filter((s) => s.kind === 'record_deadline_passed')).toHaveLength(1);
    expect(steps[0]).toMatchObject({ rule_id: 'cpr-6-4-1-b-no-acknowledgement' });
  });

  it('drafts a follow-up when the first review runs out, without moving the case', () => {
    const c: TickCase = {
      ...awaitingAck,
      status: 'first_review',
      next_deadline_at: '2026-11-06T09:00:00.000Z',
      next_deadline_rule: 'annex-d-j019-first-review',
    };
    const events = [sent, event('tracking_number_recorded', '2026-11-03T09:00:00Z')];

    const steps = planTick(c, events, new Date('2026-11-06T10:00:00Z'));

    expect(steps).toContainEqual({
      kind: 'create_draft',
      draft: 'follow_up',
      rule_id: 'annex-d-j019-first-review',
    });
    expect(steps.some((s) => s.kind === 'move_status')).toBe(false);
  });

  it('never touches a closed case', () => {
    const closed: TickCase = { ...awaitingAck, status: 'closed', closed_reason: 'credited' };

    expect(planTick(closed, [sent], new Date('2026-12-01T00:00:00Z'))).toEqual([]);
  });
});

describe('runTick', () => {
  it('applies each case and carries on when one fails', async () => {
    const appliedTo: string[] = [];
    const store: TickStore = {
      openCases: async () => [
        { case: { ...awaitingAck, id: 'broken' }, events: [sent] },
        { case: awaitingAck, events: [sent] },
        { case: { ...awaitingAck, id: 'quiet' }, events: [sent] },
      ],
      apply: async (id) => {
        if (id === 'broken') throw new Error('database is locked');
        appliedTo.push(id);
      },
    };

    const report = await runTick(store, new Date('2026-11-03T10:00:00Z'));

    expect(report).toEqual({ checked: 3, changed: 2, failed: ['broken'] });
    expect(appliedTo).toEqual(['case-1', 'quiet']);
  });
});
