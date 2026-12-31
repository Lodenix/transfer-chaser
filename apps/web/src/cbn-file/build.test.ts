import { describe, expect, it } from 'vitest';
import type { CaseDetail } from '../../../server/src/contracts/api';
import type { CaseEvent } from '../../../server/src/contracts/event';
import { buildCbnFile, cbnFileText, maskAccountNumbers, parseCbnFileResponse } from './build';

const now = new Date('2026-12-31T09:00:00.000Z');

function event(id: string, at: string, type: CaseEvent['type'], extra: Partial<CaseEvent> = {}) {
  return {
    id,
    case_id: 'case-9',
    at,
    type,
    actor: 'user',
    text: `${type} happened`,
    evidence_url: null,
    data: null,
    ...extra,
  } satisfies CaseEvent;
}

// Made-up case: every name, number and reference here is invented.
function detail(overrides: Partial<CaseDetail['case']> = {}): CaseDetail {
  return {
    case: {
      id: 'case-9',
      code: 'CH-0009',
      owner_id: 'user-1',
      status: 'cbn_ready',
      transfer_type: 'interbank',
      amount_kobo: 4_500_000,
      currency: 'NGN',
      transfer_time: '2026-12-28T08:00:00.000Z',
      sending_bank: 'providus',
      receiving_bank: 'opay',
      reference: 'SIM-REF-0009',
      recipient_last4: '4821',
      tracking_number: 'TRK-0009',
      next_deadline_at: null,
      next_deadline_rule: null,
      box_folder_id: null,
      opened_at: '2026-12-28T08:30:00.000Z',
      closed_at: null,
      closed_reason: null,
      ...overrides,
    },
    events: [
      event('e3', '2026-12-30T09:00:00.000Z', 'deadline_passed', {
        actor: 'system',
        data: { rule_id: 'annex-d-j019-second-review', due_at: '2026-12-30T08:00:00.000Z' },
      }),
      event('e1', '2026-12-28T08:30:00.000Z', 'alert_uploaded'),
      event('e2', '2026-12-29T10:00:00.000Z', 'bank_reply_received', {
        actor: 'bank',
        text: 'Bank wrote about account 0123456789',
        evidence_url: 'javascript:alert(1)',
      }),
    ],
    drafts: [
      {
        id: 'd2',
        case_id: 'case-9',
        kind: 'second_review',
        to_address: 'complaints@bank.example',
        subject: 'CH-0009: Request for a second review',
        body: 'Second review please.',
        created_at: '2026-12-29T12:00:00.000Z',
        approved_by: null,
        approved_at: null,
      },
      {
        id: 'd1',
        case_id: 'case-9',
        kind: 'complaint',
        to_address: 'complaints@bank.example',
        subject: 'CH-0009: Failed transfer',
        body: 'Debited from 0123456789 but not credited.',
        created_at: '2026-12-28T08:40:00.000Z',
        approved_by: 'user-1',
        approved_at: '2026-12-28T08:50:00.000Z',
      },
    ],
  };
}

describe('buildCbnFile', () => {
  it('puts events and letters oldest first without changing the input', () => {
    const input = detail();
    const file = buildCbnFile(input, now);
    expect(file.timeline.map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(file.letters.map((d) => d.id)).toEqual(['d1', 'd2']);
    expect(input.events[0]?.id).toBe('e3');
    expect(file.generated_at).toBe(now.toISOString());
  });

  it('cites J019 for a transfer to another bank and F007 within the same bank', () => {
    const interbank = buildCbnFile(detail(), now).rules.map((r) => r.id);
    expect(interbank).toContain('annex-d-j019-first-review');
    expect(interbank).not.toContain('annex-d-f007-first-review');

    const sameBank = buildCbnFile(detail({ transfer_type: 'same_bank' }), now).rules;
    expect(sameBank.map((r) => r.id)).toContain('annex-d-f007-second-review');
    expect(sameBank.find((r) => r.id === 'annex-d-f007-first-review')?.limit).toBe(
      '1 working day from the acknowledgement',
    );
  });

  it('gives 6.4.1(b) as the reason when the bank never acknowledged', () => {
    const file = buildCbnFile(detail({ tracking_number: null }), now);
    expect(file.ready).toBe(true);
    expect(file.basis).toContain('6.4.1(b)');
  });

  it('lists the deadlines the bank missed, from the rules file', () => {
    const [missed] = buildCbnFile(detail(), now).missed;
    expect(missed?.source).toContain('Annexure D, J019');
    expect(missed?.due_at).toBe('2026-12-30T08:00:00.000Z');
  });

  it('marks an open case as a preview, and a closed one as not needed', () => {
    expect(buildCbnFile(detail({ status: 'first_review' }), now).ready).toBe(false);
    const closed = buildCbnFile(detail({ status: 'closed', closed_reason: 'credited' }), now);
    expect(closed.basis).toContain('money arrived');
  });

  it('masks full account numbers and drops unsafe links', () => {
    const file = buildCbnFile(detail(), now);
    const text = cbnFileText(file);
    expect(text).not.toContain('0123456789');
    expect(text).toContain('••••••6789');
    expect(text).toContain('•••• 4821');
    expect(file.evidence.find((item) => item.label.startsWith('Bank wrote'))?.url).toBeNull();
  });

  it('links the uploaded alert, and labels it in the demo', () => {
    const live = buildCbnFile(detail(), now, { alertUrl: '/api/cases/case-9/alert' });
    expect(live.evidence[0]).toMatchObject({ url: '/api/cases/case-9/alert' });
    const demo = buildCbnFile(detail(), now, { simulated: true });
    expect(demo.evidence[0]?.label).toContain('simulated');
  });

  it('copes with a case that has no events, letters or tracking number', () => {
    const empty = { ...detail({ tracking_number: null }), events: [], drafts: [] };
    const file = buildCbnFile(empty, now);
    expect(file.evidence).toEqual([]);
    const text = cbnFileText(file);
    expect(text).toContain('Nothing recorded yet.');
    expect(text).toContain('No letters yet.');
    expect(text).toContain('The bank did not give one');
  });
});

describe('cbnFileText', () => {
  it('shows naira and Lagos time, and stamps the demo as simulated', () => {
    const text = cbnFileText(buildCbnFile(detail(), now, { simulated: true }));
    expect(text.startsWith('SIMULATED')).toBe(true);
    expect(text).toContain('₦45,000.00');
    // 08:00 UTC is 09:00 in Lagos.
    expect(text).toContain('28 Dec 2026, 09:00 (Lagos)');
    expect(text).toContain('Not legal advice');
    expect(cbnFileText(buildCbnFile(detail(), now))).not.toContain('SIMULATED');
  });
});

describe('parseCbnFileResponse', () => {
  it('accepts a well-formed file from the server and masks it', () => {
    const file = buildCbnFile(detail(), now);
    const leaky = { ...file, timeline: [{ ...file.timeline[0], text: 'Account 0123456789' }] };
    const parsed = parseCbnFileResponse({ cbn_file: leaky });
    expect(parsed?.case.code).toBe('CH-0009');
    expect(parsed?.timeline[0]?.text).toBe('Account ••••••6789');
  });

  it('refuses anything else', () => {
    expect(parseCbnFileResponse(null)).toBeNull();
    expect(parseCbnFileResponse('oops')).toBeNull();
    expect(parseCbnFileResponse({ cbn_file: { case: {} } })).toBeNull();
    const file = buildCbnFile(detail(), now);
    expect(parseCbnFileResponse({ cbn_file: { ...file, letters: [{}] } })).toBeNull();
  });
});

describe('maskAccountNumbers', () => {
  it('keeps short numbers and the last four of a full account', () => {
    expect(maskAccountNumbers('Ref 12345, acct 9876543210.')).toBe('Ref 12345, acct ••••••3210.');
  });
});
