import { describe, expect, it } from 'vitest';
import { BANK_IDS } from '../../../server/src/contracts/bank';
import type { CaseSummary } from '../../../server/src/contracts/case';
import { buildCbnFile } from '../cbn-file/build';
import { SHOWCASE_DETAIL, SHOWCASE_SUMMARY, mergeDemoCases } from './data';
import { computeDemoStats } from './stats';

const FULL_ACCOUNT_PATTERN = /(?<!\d)\d{10}(?!\d)/;

describe('computeDemoStats', () => {
  it('returns zeros for an empty list', () => {
    expect(computeDemoStats([])).toEqual({
      totalCases: 0,
      openCases: 0,
      stuckKobo: 0,
      cbnReadyCases: 0,
      closedCases: 0,
      returnedKobo: 0,
    });
  });

  it('separates stuck open amounts from closed returned amounts', () => {
    const sample: CaseSummary[] = [
      SHOWCASE_SUMMARY,
      {
        id: 'c-1',
        code: 'CH-0001',
        status: 'awaiting_ack',
        amount_kobo: 2_000_000,
        currency: 'NGN',
        sending_bank: 'providus',
        receiving_bank: 'opay',
        next_deadline_at: null,
        next_action: null,
        simulated: true,
      },
      {
        id: 'c-3',
        code: 'CH-0003',
        status: 'closed',
        amount_kobo: 1_200_000,
        currency: 'NGN',
        sending_bank: 'uba',
        receiving_bank: 'kuda',
        next_deadline_at: null,
        next_action: null,
        simulated: true,
      },
    ];

    expect(computeDemoStats(sample)).toEqual({
      totalCases: 3,
      openCases: 2,
      stuckKobo: 6_500_000,
      cbnReadyCases: 1,
      closedCases: 1,
      returnedKobo: 1_200_000,
    });
  });
});

describe('mergeDemoCases', () => {
  it('prepends the showcase case and marks every item simulated', () => {
    const serverCase: CaseSummary = {
      id: 'case-1',
      code: 'CH-0001',
      status: 'awaiting_ack',
      amount_kobo: 2_000_000,
      currency: 'NGN',
      sending_bank: 'providus',
      receiving_bank: 'opay',
      next_deadline_at: null,
      next_action: null,
    };

    const merged = mergeDemoCases([serverCase]);
    expect(merged.map((c) => c.id)).toEqual(['demo-cbn-1', 'case-1']);
    expect(merged.every((c) => c.simulated === true)).toBe(true);
  });

  it('does not duplicate the showcase case if the server already includes it', () => {
    const merged = mergeDemoCases([SHOWCASE_SUMMARY]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.simulated).toBe(true);
  });
});

describe('SHOWCASE_DETAIL safety and CBN file compatibility', () => {
  it('uses valid banks, positive integer kobo and a masked 4-digit account', () => {
    const c = SHOWCASE_DETAIL.case;
    expect(BANK_IDS).toContain(c.sending_bank);
    expect(BANK_IDS).toContain(c.receiving_bank);
    expect(Number.isInteger(c.amount_kobo) && c.amount_kobo > 0).toBe(true);
    expect(c.recipient_last4).toMatch(/^\d{4}$/);
    expect(SHOWCASE_SUMMARY.simulated).toBe(true);
  });

  it('never contains a 10-digit account number anywhere in events or drafts', () => {
    const serialized = JSON.stringify({
      events: SHOWCASE_DETAIL.events,
      drafts: SHOWCASE_DETAIL.drafts,
    });
    expect(FULL_ACCOUNT_PATTERN.test(serialized)).toBe(false);
  });

  it('includes the case code in every draft subject and valid ISO dates', () => {
    for (const draft of SHOWCASE_DETAIL.drafts) {
      expect(draft.subject).toContain(SHOWCASE_DETAIL.case.code);
      expect(Number.isNaN(Date.parse(draft.created_at))).toBe(false);
    }
    for (const event of SHOWCASE_DETAIL.events) {
      expect(Number.isNaN(Date.parse(event.at))).toBe(false);
    }
  });

  it('feeds cleanly into Stage 1 buildCbnFile with both missed deadlines detected', () => {
    const file = buildCbnFile(SHOWCASE_DETAIL, new Date('2026-12-31T09:00:00.000Z'), {
      simulated: true,
    });
    expect(file.ready).toBe(true);
    expect(file.simulated).toBe(true);
    expect(file.missed).toHaveLength(2);
    expect(file.missed[0]?.due_at).toBe('2026-12-21T08:25:00.000Z');
    expect(file.missed[1]?.due_at).toBe('2026-12-24T08:00:00.000Z');
  });
});
