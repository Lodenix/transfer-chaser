export const EVENT_TYPES = [
  'alert_uploaded',
  'fields_extracted',
  'fields_corrected',
  'fields_confirmed',
  'draft_created',
  'draft_approved',
  'complaint_sent',
  'bank_reply_received',
  'reply_summarised',
  'tracking_number_recorded',
  'deadline_set',
  'deadline_passed',
  'second_review_requested',
  'bank_decision_recorded',
  'deadline_warned',
  'cbn_file_prepared',
  'credit_confirmed',
  'case_withdrawn',
  'upload_rejected',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export type EventActor = 'user' | 'agent' | 'bank' | 'system';

export type CaseEvent = {
  id: string;
  case_id: string;
  at: string;
  type: EventType;
  actor: EventActor;
  text: string;
  evidence_url: string | null;
  data: Record<string, unknown> | null;
};
