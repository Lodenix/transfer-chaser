import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../db/database.js';
import { createSqliteInboxStore } from './sqlite-store.js';
import type { InboxReply, InboxStore } from './store.js';

const AT = '2026-12-30T09:00:00.000Z';

function reply(overrides: Partial<InboxReply> = {}): InboxReply {
  return {
    message_id: '<reply-1@bank.example>',
    thread_id: 'thread-1',
    inbox_id: 'chaser@agentmail.example',
    from: 'Complaints <complaints@bank.example>',
    subject: 'RE: Failed transfer CH-0007',
    text: 'We have logged your complaint. Tracking number BK-55210.',
    received_at: AT,
    attachment_count: 0,
    match: { case_id: 'case-7', by: 'code' },
    ...overrides,
  };
}

function events(db: DatabaseSync) {
  return db.prepare('SELECT case_id, type, actor, text, data FROM case_events').all();
}

describe('SQLite inbox store', () => {
  let db: DatabaseSync;
  let store: InboxStore;

  beforeEach(() => {
    db = openDatabase(':memory:');
    db.exec(`INSERT INTO users (id, email, name, password_hash, consent_at)
      VALUES ('user-1', 'test@example.com', 'Test User', 'hash', '${AT}')`);
    db.exec(`INSERT INTO cases (id, code, owner_id, status, reference, opened_at)
      VALUES ('case-7', 'CH-0007', 'user-1', 'needs_review', 'SAMPLE-REF-0007', '${AT}')`);
    store = createSqliteInboxStore(db);
  });

  it('claims a webhook event once', async () => {
    expect(await store.claimEvent('evt-1', AT)).toBe(true);
    expect(await store.claimEvent('evt-1', AT)).toBe(false);
    expect(await store.claimEvent('evt-2', AT)).toBe(true);
  });

  it('lists the cases a reply could belong to', async () => {
    expect(await store.casesForMatching()).toEqual([
      { id: 'case-7', code: 'CH-0007', reference: 'SAMPLE-REF-0007', status: 'needs_review' },
    ]);
  });

  it('keeps a matched reply and records it on the case timeline', async () => {
    expect(await store.saveReply(reply())).toBe(true);

    expect(db.prepare('SELECT case_id, matched_by FROM inbox_messages').all()).toEqual([
      { case_id: 'case-7', matched_by: 'code' },
    ]);
    expect(events(db)).toEqual([
      {
        case_id: 'case-7',
        type: 'bank_reply_received',
        actor: 'bank',
        text: 'The bank replied: RE: Failed transfer CH-0007',
        data: JSON.stringify({ message_id: '<reply-1@bank.example>', matched_by: 'code' }),
      },
    ]);
  });

  it('never files the same email twice', async () => {
    await store.saveReply(reply());

    expect(await store.saveReply(reply())).toBe(false);
    expect(events(db)).toHaveLength(1);
  });

  it('keeps an unmatched reply for the user to sort, without touching any case', async () => {
    const unmatched = reply({ match: { case_id: null, by: 'none', reason: 'No case code' } });

    expect(await store.saveReply(unmatched)).toBe(true);
    expect(db.prepare('SELECT case_id, unmatched_reason FROM inbox_messages').all()).toEqual([
      { case_id: null, unmatched_reason: 'No case code' },
    ]);
    expect(events(db)).toEqual([]);
  });

  it('keeps nothing if the timeline cannot be written', async () => {
    const lost = reply({ match: { case_id: 'case-missing', by: 'code' } });

    await expect(store.saveReply(lost)).rejects.toThrow(/FOREIGN KEY/);
    expect(db.prepare('SELECT * FROM inbox_messages').all()).toEqual([]);
  });

  it('shortens a long subject in the timeline', async () => {
    await store.saveReply(reply({ subject: `RE: ${'x'.repeat(300)}` }));

    const [event] = events(db);
    expect(String(event?.text).length).toBeLessThan(150);
  });
});
