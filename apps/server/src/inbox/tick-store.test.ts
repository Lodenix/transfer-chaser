import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../db/database.js';
import { runTick } from './tick.js';
import { createSqliteTickStore, type TickStoreDeps } from './tick-store.js';

const SENT = '2026-11-02T09:00:00.000Z'; // a Monday
const DAY_AFTER = new Date('2026-11-03T10:00:00Z'); // past the 24-hour acknowledgement limit
const WEEK_AFTER = new Date('2026-11-10T10:00:00Z'); // past the 3-day no-acknowledgement limit

function caseRow(db: DatabaseSync) {
  return db
    .prepare('SELECT status, next_deadline_at, next_deadline_rule FROM cases WHERE id = ?')
    .get('case-1');
}
const eventTypes = (db: DatabaseSync) =>
  db
    .prepare('SELECT type FROM case_events ORDER BY at, type')
    .all()
    .map((row) => row.type);

describe('SQLite tick store', () => {
  let db: DatabaseSync;
  const quiet: TickStoreDeps = { log: () => {}, now: () => DAY_AFTER };

  beforeEach(() => {
    db = openDatabase(':memory:');
    db.exec(`INSERT INTO users (id, email, name, password_hash, consent_at)
      VALUES ('user-1', 'test@example.com', 'Test User', 'hash', '${SENT}')`);
    db.exec(`INSERT INTO cases (id, code, owner_id, status, transfer_type, amount_kobo,
        transfer_time, sending_bank, receiving_bank, reference, opened_at)
      VALUES ('case-1', 'CH-0001', 'user-1', 'awaiting_ack', 'interbank', 2000000,
        '2026-11-02T08:00:00.000Z', 'opay', 'gtbank', 'SAMPLE-REF-0001', '${SENT}')`);
    db.exec(`INSERT INTO case_events (id, case_id, at, type, actor, text)
      VALUES ('event-1', 'case-1', '${SENT}', 'complaint_sent', 'user', 'Complaint sent')`);
  });

  it('records a missed deadline and moves to the next one', async () => {
    const report = await runTick(createSqliteTickStore(db, quiet), DAY_AFTER);

    expect(report).toEqual({ checked: 1, changed: 1, failed: [] });
    expect(eventTypes(db)).toEqual(['complaint_sent', 'deadline_passed']);
    expect(caseRow(db)).toMatchObject({
      status: 'awaiting_ack',
      next_deadline_rule: 'cpr-6-4-1-b-no-acknowledgement',
    });
  });

  it('changes nothing when run twice', async () => {
    const store = createSqliteTickStore(db, quiet);
    await runTick(store, DAY_AFTER);
    const before = { events: eventTypes(db), case: caseRow(db) };

    expect(await runTick(store, DAY_AFTER)).toEqual({ checked: 1, changed: 0, failed: [] });
    expect({ events: eventTypes(db), case: caseRow(db) }).toEqual(before);
  });

  it('saves the letter a deadline asks for, with the address it was given', async () => {
    const writeDraft = vi.fn(async () => ({
      to_address: 'complaints@bank.example',
      subject: 'CH-0001: Follow-up',
      body: 'Please give a tracking number.',
    }));
    await runTick(createSqliteTickStore(db, { ...quiet, writeDraft }), DAY_AFTER);

    expect(writeDraft).toHaveBeenCalledWith('follow_up', 'case-1');
    expect(db.prepare('SELECT kind, to_address, approved_at FROM drafts').all()).toEqual([
      { kind: 'follow_up', to_address: 'complaints@bank.example', approved_at: null },
    ]);
    expect(eventTypes(db)).toContain('draft_created');
  });

  it('skips a letter it cannot write yet, and says so', async () => {
    const log = vi.fn();
    await runTick(createSqliteTickStore(db, { ...quiet, log }), DAY_AFTER);

    expect(db.prepare('SELECT * FROM drafts').all()).toEqual([]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('no follow_up letter yet'));
  });

  it('changes nothing for a case whose letter fails, so the next run tries again', async () => {
    const writeDraft = vi.fn(async () => {
      throw new Error('AI unavailable');
    });
    const report = await runTick(createSqliteTickStore(db, { ...quiet, writeDraft }), DAY_AFTER);

    expect(report.failed).toEqual(['case-1']);
    expect(eventTypes(db)).toEqual(['complaint_sent']);
  });

  it('moves a case with no acknowledgement after 3 days to cbn_ready', async () => {
    const store = createSqliteTickStore(db, { ...quiet, now: () => WEEK_AFTER });
    await runTick(store, DAY_AFTER);
    await runTick(store, WEEK_AFTER);

    expect(caseRow(db)).toMatchObject({ status: 'cbn_ready' });
    expect(eventTypes(db).filter((type) => type === 'deadline_passed')).toHaveLength(2);
  });

  it('leaves closed cases and cases still being read alone', async () => {
    db.exec(`INSERT INTO cases (id, code, owner_id, status, opened_at)
      VALUES ('case-2', 'CH-0002', 'user-1', 'needs_review', '${SENT}')`);
    db.exec(`UPDATE cases SET status = 'closed', closed_reason = 'credited',
      closed_at = '${SENT}' WHERE id = 'case-1'`);

    expect(await runTick(createSqliteTickStore(db, quiet), WEEK_AFTER)).toEqual({
      checked: 0,
      changed: 0,
      failed: [],
    });
  });
});
