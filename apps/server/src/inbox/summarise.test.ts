import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BankEmail, ReplySummary } from '../ai/letter-drafts/types.js';
import { openDatabase } from '../db/database.js';
import type { InboxReply } from './store.js';
import { createReplySummariser } from './summarise.js';

const AT = '2026-12-30T09:00:00.000Z';
const NOW = new Date('2026-12-30T09:00:05.000Z');

function reply(overrides: Partial<InboxReply> = {}): InboxReply {
  return {
    message_id: '<reply-1@bank.example>',
    thread_id: 'thread-1',
    inbox_id: 'chaser@agentmail.example',
    from: 'Complaints <complaints@bank.example>',
    subject: 'RE: Failed transfer CH-0007',
    text: 'We have logged your complaint on account 0123456789. Tracking number BK-55210.',
    received_at: AT,
    attachment_count: 0,
    match: { case_id: 'case-7', by: 'code' },
    ...overrides,
  };
}

const summary: ReplySummary = {
  kind: 'acknowledgement',
  tracking_number: { value: 'BK-55210', confidence: 0.9, quote: 'Tracking number BK-55210' },
  says_resolved: false,
  summary:
    'The bank logged the complaint for account 0123456789 and gave tracking number BK-55210.',
  suggested_next_step: 'record_tracking_number',
};

describe('reply summariser', () => {
  let db: DatabaseSync;
  const caseRow = () =>
    db
      .prepare("SELECT status, tracking_number, next_deadline_at FROM cases WHERE id = 'case-7'")
      .get();
  const summaries = () =>
    db
      .prepare("SELECT actor, at, text, data FROM case_events WHERE type = 'reply_summarised'")
      .all()
      .map((row) => ({ ...row, data: JSON.parse(String(row.data)) }));

  beforeEach(() => {
    db = openDatabase(':memory:');
    db.exec(`INSERT INTO users (id, email, name, password_hash, consent_at)
      VALUES ('user-1', 'test@example.com', 'Test User', 'hash', '${AT}')`);
    db.exec(`INSERT INTO cases (id, code, owner_id, status, reference, opened_at)
      VALUES ('case-7', 'CH-0007', 'user-1', 'needs_review', 'SAMPLE-REF-0007', '${AT}')`);
  });

  it('records the summary as a suggestion, with account numbers masked', async () => {
    const summarise = vi.fn<(email: BankEmail) => Promise<ReplySummary>>(async () => summary);
    const before = caseRow();
    await createReplySummariser({ db, summarise, now: () => NOW, log: () => {} })(reply());

    expect(summarise).toHaveBeenCalledWith({
      from: 'Complaints <complaints@bank.example>',
      subject: 'RE: Failed transfer CH-0007',
      body: 'We have logged your complaint on account 0123456789. Tracking number BK-55210.',
      received_at: AT,
    });
    expect(summaries()).toEqual([
      {
        actor: 'agent',
        at: NOW.toISOString(),
        text: 'The bank logged the complaint for account ••••••6789 and gave tracking number BK-55210.',
        data: {
          message_id: '<reply-1@bank.example>',
          kind: 'acknowledgement',
          says_resolved: false,
          suggested_next_step: 'record_tracking_number',
          tracking_number: {
            value: 'BK-55210',
            confidence: 0.9,
            quote: 'Tracking number BK-55210',
          },
        },
      },
    ]);
    // A suggestion only: the case itself is untouched.
    expect(caseRow()).toEqual(before);
  });

  it('summarises each message once', async () => {
    const summarise = vi.fn(async () => summary);
    const onReply = createReplySummariser({ db, summarise, now: () => NOW, log: () => {} });
    await onReply(reply());
    await onReply(reply());

    expect(summarise).toHaveBeenCalledTimes(1);
    expect(summaries()).toHaveLength(1);
  });

  it('leaves the filed reply alone when the AI fails', async () => {
    const log = vi.fn();
    const summarise = vi.fn(async (): Promise<ReplySummary> => {
      throw new Error('Gemini is down');
    });
    await createReplySummariser({ db, summarise, now: () => NOW, log })(reply());

    expect(summaries()).toEqual([]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Gemini is down'));
  });

  it('does nothing for a reply that matched no case', async () => {
    const summarise = vi.fn(async () => summary);
    await createReplySummariser({ db, summarise, now: () => NOW, log: () => {} })(
      reply({ match: { case_id: null, by: 'none', reason: 'No case code.' } }),
    );

    expect(summarise).not.toHaveBeenCalled();
  });
});
