import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDatabase } from './database.js';

const addUser = `INSERT INTO users (id, email, name, password_hash, consent_at)
  VALUES ('user-1', 'test@example.com', 'Test User', 'hash', '2026-12-28T08:00:00.000Z')`;

const addCase = `INSERT INTO cases (id, code, owner_id, status, opened_at)
  VALUES ('case-1', 'CH-0001', 'user-1', 'needs_review', '2026-12-28T08:00:00.000Z')`;

describe('database', () => {
  it('keeps data after it is closed and opened again', () => {
    const folder = mkdtempSync(join(tmpdir(), 'chaser-'));
    const path = join(folder, 'data', 'test.sqlite');

    try {
      const first = openDatabase(path);
      first.exec(addUser);
      first.close();

      const second = openDatabase(path);
      const user = second.prepare('SELECT email FROM users WHERE id = ?').get('user-1');
      second.close();

      expect(user?.email).toBe('test@example.com');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('refuses a case without a real owner', () => {
    const db = openDatabase(':memory:');

    expect(() => db.exec(addCase)).toThrow(/FOREIGN KEY/);
  });

  it('refuses to confirm a case with missing details', () => {
    const db = openDatabase(':memory:');
    db.exec(addUser);
    db.exec(addCase);

    expect(() => db.exec("UPDATE cases SET status = 'ready_to_send'")).toThrow(/CHECK/);
  });

  it('never lets an event be edited', () => {
    const db = openDatabase(':memory:');
    db.exec(addUser);
    db.exec(addCase);
    db.exec(`INSERT INTO case_events (id, case_id, at, type, actor, text)
      VALUES ('event-1', 'case-1', '2026-12-28T08:00:00.000Z', 'alert_uploaded', 'user', 'Uploaded')`);

    expect(() => db.exec("UPDATE case_events SET text = 'changed'")).toThrow(/cannot be edited/);
  });

  it('never lets an event be deleted, even with its case', () => {
    const db = openDatabase(':memory:');
    db.exec(addUser);
    db.exec(addCase);
    db.exec(`INSERT INTO case_events (id, case_id, at, type, actor, text)
      VALUES ('event-1', 'case-1', '2026-12-28T08:00:00.000Z', 'alert_uploaded', 'user', 'Uploaded')`);

    expect(() => db.exec('DELETE FROM case_events')).toThrow(/cannot be deleted/);
    expect(() => db.exec('DELETE FROM cases')).toThrow(/cannot be deleted/);
  });
});
