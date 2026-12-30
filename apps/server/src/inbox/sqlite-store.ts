import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { CASE_STATUSES, type CaseStatus } from '../contracts/case.js';
import type { MatchableCase } from './match.js';
import type { InboxReply, InboxStore } from './store.js';

// The timeline line is shown to the user, so keep it to one readable line.
const MAX_SUBJECT_IN_EVENT = 120;

/** The inbox store on the Sprite's SQLite database. Tables come from migration 3. */
export function createSqliteInboxStore(db: DatabaseSync): InboxStore {
  const claim = db.prepare(
    'INSERT INTO inbox_events (event_id, claimed_at) VALUES (?, ?) ON CONFLICT DO NOTHING',
  );
  const cases = db.prepare('SELECT id, code, reference, status FROM cases');
  const keepMessage = db.prepare(
    `INSERT INTO inbox_messages (message_id, thread_id, inbox_id, from_address, subject, text,
       received_at, attachment_count, case_id, matched_by, unmatched_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (message_id) DO NOTHING`,
  );
  const recordEvent = db.prepare(
    `INSERT INTO case_events (id, case_id, at, type, actor, text, evidence_url, data)
     VALUES (?, ?, ?, 'bank_reply_received', 'bank', ?, NULL, ?)`,
  );

  return {
    async claimEvent(eventId, at) {
      return claim.run(eventId, at).changes === 1;
    },

    async casesForMatching() {
      return cases.all().map((row): MatchableCase => ({
        id: String(row.id),
        code: String(row.code),
        reference: row.reference === null ? null : String(row.reference),
        status: toStatus(row.status),
      }));
    },

    async saveReply(reply) {
      const { match } = reply;
      db.exec('BEGIN');
      try {
        const kept = keepMessage.run(
          reply.message_id,
          reply.thread_id,
          reply.inbox_id,
          reply.from,
          reply.subject,
          reply.text,
          reply.received_at,
          reply.attachment_count,
          match.case_id,
          match.by,
          match.by === 'none' ? match.reason : null,
        );
        if (kept.changes === 0) {
          db.exec('ROLLBACK');
          return false;
        }
        if (match.case_id !== null) {
          recordEvent.run(
            randomUUID(),
            match.case_id,
            reply.received_at,
            eventText(reply),
            JSON.stringify({ message_id: reply.message_id, matched_by: match.by }),
          );
        }
        db.exec('COMMIT');
        return true;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function eventText(reply: InboxReply): string {
  const subject = reply.subject.replace(/\s+/g, ' ').trim();
  if (!subject) return 'The bank replied.';
  const short =
    subject.length > MAX_SUBJECT_IN_EVENT
      ? `${subject.slice(0, MAX_SUBJECT_IN_EVENT)}...`
      : subject;
  return `The bank replied: ${short}`;
}

function toStatus(value: unknown): CaseStatus {
  const found = CASE_STATUSES.find((status) => status === value);
  if (!found) throw new Error(`Unknown case status in the database: ${String(value)}`);
  return found;
}
