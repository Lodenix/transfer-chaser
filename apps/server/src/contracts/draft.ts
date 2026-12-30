export type DraftKind = 'complaint' | 'follow_up' | 'second_review' | 'cbn_file';

export type Draft = {
  id: string;
  case_id: string;
  kind: DraftKind;
  to_address: string;
  subject: string;
  body: string;
  created_at: string;
  approved_by: string | null;
  approved_at: string | null;
};
