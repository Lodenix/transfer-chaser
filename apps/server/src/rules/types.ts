// The parts of docs/contracts/ the rules engine reads. Ibrahim's full Case and CaseEvent
// (issue #6) fit these shapes. Once apps/server/src/contracts/ lands, import the unions from there.

export type CaseStatus =
  | 'needs_review'
  | 'ready_to_send'
  | 'awaiting_ack'
  | 'first_review'
  | 'second_review'
  | 'cbn_ready'
  | 'closed';

export type TransferType = 'interbank' | 'same_bank';

export type EventType =
  | 'alert_uploaded'
  | 'fields_extracted'
  | 'fields_corrected'
  | 'fields_confirmed'
  | 'draft_created'
  | 'draft_approved'
  | 'complaint_sent'
  | 'bank_reply_received'
  | 'reply_summarised'
  | 'tracking_number_recorded'
  | 'deadline_set'
  | 'deadline_passed'
  | 'second_review_requested'
  | 'cbn_file_prepared'
  | 'credit_confirmed'
  | 'case_withdrawn'
  | 'upload_rejected';

export type Case = {
  status: CaseStatus;
  transfer_type: TransferType;
  closed_reason: 'credited' | 'withdrawn' | null;
};

export type CaseEvent = {
  type: EventType;
  at: string;
};

export type RuleId =
  | 'cpr-6-3-2-acknowledgement'
  | 'cpr-6-4-1-b-no-acknowledgement'
  | 'annex-d-j019-first-review'
  | 'annex-d-j019-second-review'
  | 'annex-d-f007-first-review'
  | 'annex-d-f007-second-review'
  | 'cpr-6-3-13-second-review-request'
  | 'cpr-6-4-1-c-cbn-escalation';

export type ExpiryAction =
  | 'remind_tracking_number'
  | 'draft_follow_up'
  | 'request_second_review'
  | 'prepare_cbn_file'
  | 'warn_window_closing';

export type Rule = {
  id: RuleId;
  // Without a transfer_type, the rule applies to both kinds of transfer.
  applies_to: { status: CaseStatus; transfer_type?: TransferType };
  limit: { amount: number; unit: 'hours' | 'days' | 'working_days' };
  starts_from: EventType;
  on_expiry: ExpiryAction;
  source: string;
  note?: string;
};

export type Deadline = {
  rule_id: RuleId;
  due_at: string;
  on_expiry: ExpiryAction;
  source: string;
};
