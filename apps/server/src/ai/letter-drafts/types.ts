import type { BankId } from '../../contracts/bank.js';
import type { Case } from '../../contracts/case.js';
import type { CaseEvent } from '../../contracts/event.js';
import type { Field } from '../extract-alert/types.js';

export type LetterKind = 'complaint' | 'follow_up' | 'second_review' | 'cbn_file';

export type LetterDraft = {
  kind: LetterKind;
  subject: string;
  body: string;
};

export type BankReplyKind =
  'acknowledgement' | 'decision' | 'request_for_info' | 'auto_reply' | 'other';

export type SuggestedNextStep =
  'record_tracking_number' | 'ask_user_to_check_credit' | 'send_info' | 'wait' | 'none';

export type ReplySummary = {
  kind: BankReplyKind;
  tracking_number: Field<string>;
  says_resolved: boolean;
  summary: string;
  suggested_next_step: SuggestedNextStep;
};

export type BankEmail = {
  from: string;
  subject: string;
  body: string;
  received_at: string;
};

export type DraftCase = Case & {
  code: string;
  amount_kobo: number;
  currency: 'NGN';
  transfer_time: string;
  sending_bank: BankId;
  receiving_bank: BankId;
  reference: string;
  recipient_last4: string | null;
  tracking_number: string | null;
  opened_at: string;
};

export type DraftEvent = Pick<CaseEvent, 'type' | 'at'>;
