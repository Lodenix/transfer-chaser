import type { DatabaseSync } from 'node:sqlite';
import type { CaseDetail } from '../contracts/api.js';
import type { Case, CaseStatus, CaseSummary } from '../contracts/case.js';
import type { Draft } from '../contracts/draft.js';
import type { CaseEvent } from '../contracts/event.js';

const NEXT_ACTION: Record<CaseStatus, string | null> = {
  needs_review: 'Check the details we read from your alert',
  ready_to_send: 'Approve and send your complaint',
  awaiting_ack: 'Ask the bank for a tracking number',
  first_review: 'Wait for the bank to decide',
  second_review: 'Wait for the bank to decide again',
  cbn_ready: 'Send your file to the Central Bank',
  closed: null,
};

export function listCases(db: DatabaseSync, ownerId: string): CaseSummary[] {
  const rows = db
    .prepare(
      `SELECT id, code, status, amount_kobo, currency, sending_bank, receiving_bank, next_deadline_at
       FROM cases WHERE owner_id = ?
       ORDER BY status = 'closed', next_deadline_at IS NULL, next_deadline_at, opened_at DESC`,
    )
    .all(ownerId) as unknown as Omit<CaseSummary, 'next_action'>[];

  return rows.map((row) => ({ ...row, next_action: NEXT_ACTION[row.status] }));
}

export function findCaseDetail(db: DatabaseSync, ownerId: string, id: string): CaseDetail | null {
  const found = db.prepare('SELECT * FROM cases WHERE id = ? AND owner_id = ?').get(id, ownerId);
  if (!found) return null;

  const events = db
    .prepare('SELECT * FROM case_events WHERE case_id = ? ORDER BY at, rowid')
    .all(id);
  const drafts = db.prepare('SELECT * FROM drafts WHERE case_id = ? ORDER BY created_at').all(id);

  return {
    case: found as Case,
    events: events.map((row) => ({
      ...row,
      data: row.data === null ? null : JSON.parse(String(row.data)),
    })) as CaseEvent[],
    drafts: drafts as Draft[],
  };
}

export function insertCase(db: DatabaseSync, item: Case): void {
  db.prepare(
    `INSERT INTO cases VALUES (
      :id, :code, :owner_id, :status, :transfer_type, :amount_kobo, :currency, :transfer_time,
      :sending_bank, :receiving_bank, :reference, :recipient_last4, :tracking_number,
      :next_deadline_at, :next_deadline_rule, :box_folder_id, :opened_at, :closed_at, :closed_reason
    )`,
  ).run(item);
}

export function insertEvent(db: DatabaseSync, event: CaseEvent): void {
  db.prepare(
    `INSERT INTO case_events VALUES (:id, :case_id, :at, :type, :actor, :text, :evidence_url, :data)`,
  ).run({ ...event, data: event.data === null ? null : JSON.stringify(event.data) });
}

export function insertDraft(db: DatabaseSync, draft: Draft): void {
  db.prepare(
    `INSERT INTO drafts VALUES (
      :id, :case_id, :kind, :to_address, :subject, :body, :created_at, :approved_by, :approved_at
    )`,
  ).run(draft);
}
