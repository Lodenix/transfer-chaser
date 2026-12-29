import type { BankId } from './bank.js';

export const CASE_STATUSES = [
  'needs_review',
  'ready_to_send',
  'awaiting_ack',
  'first_review',
  'second_review',
  'cbn_ready',
  'closed',
] as const;

export type CaseStatus = (typeof CASE_STATUSES)[number];

export type TransferType = 'interbank' | 'same_bank';

export type ClosedReason = 'credited' | 'withdrawn';

export type Case = {
  id: string;
  code: string;
  owner_id: string;
  status: CaseStatus;
  transfer_type: TransferType;
  amount_kobo: number;
  currency: 'NGN';
  transfer_time: string;
  sending_bank: BankId;
  receiving_bank: BankId;
  reference: string;
  recipient_last4: string | null;
  tracking_number: string | null;
  next_deadline_at: string | null;
  next_deadline_rule: string | null;
  box_folder_id: string | null;
  opened_at: string;
  closed_at: string | null;
  closed_reason: ClosedReason | null;
};

export type CaseSummary = Pick<
  Case,
  | 'id'
  | 'code'
  | 'status'
  | 'amount_kobo'
  | 'currency'
  | 'sending_bank'
  | 'receiving_bank'
  | 'next_deadline_at'
> & {
  next_action: string | null;
  simulated?: true;
};
