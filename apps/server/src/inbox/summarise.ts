import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { BankEmail, ReplySummary } from '../ai/letter-drafts/types.js';
import { maskAccountNumbers } from '../cases/evidence.js';
import type { InboxReply } from './store.js';

export type SummariseReply = (email: BankEmail) => Promise<ReplySummary>;

/**
 * Runs after a bank reply is filed under its case: asks the AI for a summary and records it as
 * `reply_summarised`. The summary is a suggestion for the user. It never changes the status, the
 * tracking number or a deadline, and a failed summary leaves the filed reply as it is.
 */
export function createReplySummariser(deps: {
  db: DatabaseSync;
  summarise: SummariseReply;
  now?: () => Date;
  log?: (message: string) => void;
}): (reply: InboxReply) => Promise<void> {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? ((message: string) => console.log(`[inbox] ${message}`));
  const already = deps.db.prepare(
    `SELECT 1 FROM case_events
     WHERE case_id = ? AND type = 'reply_summarised' AND json_extract(data, '$.message_id') = ?`,
  );
  const record = deps.db.prepare(
    `INSERT INTO case_events (id, case_id, at, type, actor, text, evidence_url, data)
     VALUES (?, ?, ?, 'reply_summarised', 'agent', ?, NULL, ?)`,
  );

  return async (reply) => {
    const caseId = reply.match.case_id;
    if (caseId === null || already.get(caseId, reply.message_id)) return;

    let summary: ReplySummary;
    try {
      summary = await deps.summarise({
        from: reply.from,
        subject: reply.subject,
        body: reply.text || '(The email had no text.)',
        received_at: reply.received_at,
      });
    } catch (error) {
      log(
        `could not summarise ${reply.message_id}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return;
    }

    const tracking = summary.tracking_number;
    record.run(
      randomUUID(),
      caseId,
      now().toISOString(),
      maskAccountNumbers(summary.summary),
      JSON.stringify({
        message_id: reply.message_id,
        kind: summary.kind,
        says_resolved: summary.says_resolved,
        suggested_next_step: summary.suggested_next_step,
        tracking_number: {
          ...tracking,
          quote: tracking.quote === null ? null : maskAccountNumbers(tracking.quote),
        },
      }),
    );
    log(`summarised ${reply.message_id} for case ${caseId}`);
  };
}
