import type { CaseDetail } from '../../../server/src/contracts/api';
import type { CaseSummary } from '../../../server/src/contracts/case';

export const DEMO_DISCLAIMER =
  'Every case, amount and reply on this page is simulated with made-up data. Chaser never asks for your PIN, password, one-time code, BVN or full card number. Not legal advice, and not a promise of a refund.';

export const FLOW_STEPS = [
  { step: '1', title: 'Read the alert', detail: 'AI extracts details with exact source quotes.' },
  { step: '2', title: 'Confirm and send', detail: 'You check every field and email the bank.' },
  { step: '3', title: 'Sprite sleeps', detail: 'No keys on the Sprite; zero idle babysitting.' },
  { step: '4', title: 'Wake on reply or clock', detail: 'Tracks CBN working-day deadlines.' },
  { step: '5', title: 'CBN file ready', detail: 'Printable pack with dates, rules and letters.' },
] as const;

// A complete made-up case so visitors can walk from debit alert to a ready-to-send CBN file.
// Dates follow Nigerian public holidays: Dec 15-24, 2026 are ordinary weekdays with no holidays.
export const SHOWCASE_DETAIL: CaseDetail = {
  case: {
    id: 'demo-cbn-1',
    code: 'CH-0004',
    owner_id: 'demo-user',
    status: 'cbn_ready',
    transfer_type: 'interbank',
    amount_kobo: 4_500_000,
    currency: 'NGN',
    transfer_time: '2026-12-15T09:15:00.000Z',
    sending_bank: 'providus',
    receiving_bank: 'opay',
    reference: 'SIM-NIP-20261215-004',
    recipient_last4: '4821',
    tracking_number: 'SIM-TRK-88412',
    next_deadline_at: null,
    next_deadline_rule: null,
    box_folder_id: null,
    opened_at: '2026-12-15T09:30:00.000Z',
    closed_at: null,
    closed_reason: null,
  },
  events: [
    {
      id: 'sim-evt-1',
      case_id: 'demo-cbn-1',
      at: '2026-12-15T09:30:00.000Z',
      type: 'alert_uploaded',
      actor: 'user',
      text: 'Debit alert screenshot uploaded (simulated sample).',
      evidence_url: null,
      data: null,
    },
    {
      id: 'sim-evt-2',
      case_id: 'demo-cbn-1',
      at: '2026-12-15T09:31:00.000Z',
      type: 'fields_extracted',
      actor: 'agent',
      text: 'Read amount, banks, time, reference and last 4 digits from the alert.',
      evidence_url: null,
      data: {
        quotes: [
          {
            field: 'Amount',
            value: '₦45,000.00',
            quote: 'Debit Amt: NGN 45,000.00',
            confidence: 0.99,
          },
          {
            field: 'Reference',
            value: 'SIM-NIP-20261215-004',
            quote: 'Ref: SIM-NIP-20261215-004',
            confidence: 0.97,
          },
          {
            field: 'Recipient',
            value: 'OPay •••• 4821',
            quote: 'To: OPay / ****4821',
            confidence: 0.94,
          },
        ],
      },
    },
    {
      id: 'sim-evt-3',
      case_id: 'demo-cbn-1',
      at: '2026-12-15T09:36:00.000Z',
      type: 'fields_confirmed',
      actor: 'user',
      text: 'You confirmed every transfer detail.',
      evidence_url: null,
      data: null,
    },
    {
      id: 'sim-evt-4',
      case_id: 'demo-cbn-1',
      at: '2026-12-15T09:37:00.000Z',
      type: 'draft_created',
      actor: 'agent',
      text: 'Drafted the complaint citing CBN CPR 2019 sections 6.2.2 and 6.3.2.',
      evidence_url: null,
      data: null,
    },
    {
      id: 'sim-evt-5',
      case_id: 'demo-cbn-1',
      at: '2026-12-15T09:45:00.000Z',
      type: 'complaint_sent',
      actor: 'user',
      text: 'Complaint sent from your bank-registered email, copying the case inbox.',
      evidence_url: null,
      data: null,
    },
    {
      id: 'sim-evt-6',
      case_id: 'demo-cbn-1',
      at: '2026-12-16T08:20:00.000Z',
      type: 'bank_reply_received',
      actor: 'bank',
      text: 'Simulated bank reply acknowledged the complaint with tracking number SIM-TRK-88412.',
      evidence_url: null,
      data: null,
    },
    {
      id: 'sim-evt-7',
      case_id: 'demo-cbn-1',
      at: '2026-12-16T08:25:00.000Z',
      type: 'tracking_number_recorded',
      actor: 'user',
      text: 'Recorded tracking number SIM-TRK-88412. First-review clock started (3 working days).',
      evidence_url: null,
      data: null,
    },
    {
      id: 'sim-evt-8',
      case_id: 'demo-cbn-1',
      at: '2026-12-22T06:00:00.000Z',
      type: 'deadline_passed',
      actor: 'system',
      text: 'Simulated clock: 3 working days passed with no decision (Annexure D, J019).',
      evidence_url: null,
      data: {
        rule_id: 'annex-d-j019-first-review',
        due_at: '2026-12-21T08:25:00.000Z',
      },
    },
    {
      id: 'sim-evt-9',
      case_id: 'demo-cbn-1',
      at: '2026-12-22T08:00:00.000Z',
      type: 'second_review_requested',
      actor: 'user',
      text: 'Requested a second review in writing (2 working days under J019).',
      evidence_url: null,
      data: null,
    },
    {
      id: 'sim-evt-10',
      case_id: 'demo-cbn-1',
      at: '2026-12-24T10:00:00.000Z',
      type: 'deadline_passed',
      actor: 'system',
      text: 'Simulated clock: 2 working days passed with no resolution (Annexure D, J019).',
      evidence_url: null,
      data: {
        rule_id: 'annex-d-j019-second-review',
        due_at: '2026-12-24T08:00:00.000Z',
      },
    },
    {
      id: 'sim-evt-11',
      case_id: 'demo-cbn-1',
      at: '2026-12-24T10:01:00.000Z',
      type: 'cbn_file_prepared',
      actor: 'agent',
      text: 'Prepared the CBN escalation file with every date, rule citation and letter.',
      evidence_url: null,
      data: null,
    },
  ],
  drafts: [
    {
      id: 'sim-draft-1',
      case_id: 'demo-cbn-1',
      kind: 'complaint',
      to_address: 'complaints@bank.example',
      subject: 'CH-0004: Failed transfer, reference SIM-NIP-20261215-004',
      body: [
        'Dear Sir or Madam,',
        '',
        'On 15 Dec 2026 at 10:15 (Lagos time) I sent ₦45,000.00 from Providus Bank to OPay (account •••• 4821). My account was debited, but the recipient was not credited.',
        '',
        'Transaction reference: SIM-NIP-20261215-004',
        '',
        'Please reverse the debit or complete the transfer, and send a tracking number within 24 hours as required by sections 6.2.2 and 6.3.2 of the CBN Consumer Protection Regulations 2019.',
      ].join('\n'),
      created_at: '2026-12-15T09:37:00.000Z',
      approved_by: 'demo-user',
      approved_at: '2026-12-15T09:42:00.000Z',
    },
    {
      id: 'sim-draft-2',
      case_id: 'demo-cbn-1',
      kind: 'second_review',
      to_address: 'complaints@bank.example',
      subject: 'CH-0004: Request for a second review (SIM-TRK-88412)',
      body: [
        'Dear Sir or Madam,',
        '',
        'My complaint about transfer SIM-NIP-20261215-004 (₦45,000.00 to OPay •••• 4821) passed the 3 working days for first review without a decision. Under section 6.3.13 of the CBN Consumer Protection Regulations 2019, I request a second review.',
        '',
        'Tracking number: SIM-TRK-88412',
      ].join('\n'),
      created_at: '2026-12-22T07:30:00.000Z',
      approved_by: 'demo-user',
      approved_at: '2026-12-22T07:55:00.000Z',
    },
    {
      id: 'sim-draft-3',
      case_id: 'demo-cbn-1',
      kind: 'cbn_file',
      to_address: 'cpd@cbn.gov.example',
      subject: 'CH-0004: Escalation of unresolved failed transfer (SIM-TRK-88412)',
      body: [
        'Dear Consumer Protection Department,',
        '',
        'I am escalating an unresolved failed transfer of ₦45,000.00 sent on 15 Dec 2026 from Providus Bank to OPay (account •••• 4821), reference SIM-NIP-20261215-004.',
        '',
        'The bank acknowledged receipt (SIM-TRK-88412) but did not resolve the complaint within the first review (3 working days) or second review (2 working days) allowed under Annexure D, J019 of the CBN Consumer Protection Regulations 2019.',
      ].join('\n'),
      created_at: '2026-12-24T10:01:00.000Z',
      approved_by: null,
      approved_at: null,
    },
  ],
};

export const SHOWCASE_SUMMARY: CaseSummary = {
  id: SHOWCASE_DETAIL.case.id,
  code: SHOWCASE_DETAIL.case.code,
  status: SHOWCASE_DETAIL.case.status,
  amount_kobo: SHOWCASE_DETAIL.case.amount_kobo,
  currency: SHOWCASE_DETAIL.case.currency,
  sending_bank: SHOWCASE_DETAIL.case.sending_bank,
  receiving_bank: SHOWCASE_DETAIL.case.receiving_bank,
  next_deadline_at: SHOWCASE_DETAIL.case.next_deadline_at,
  next_action: 'Open the CBN escalation file',
  simulated: true,
};

/** Combines server demo cases with the showcase CBN-ready case, guaranteeing `simulated: true`. */
export function mergeDemoCases(apiItems: readonly CaseSummary[]): CaseSummary[] {
  const hasShowcase = apiItems.some((item) => item.id === SHOWCASE_SUMMARY.id);
  const merged = hasShowcase ? [...apiItems] : [SHOWCASE_SUMMARY, ...apiItems];
  return merged.map((item) => ({ ...item, simulated: true as const }));
}
