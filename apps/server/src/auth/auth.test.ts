import { describe, expect, it } from 'vitest';
import { openDatabase } from '../db/database.js';
import { hashPassword, verifyPassword } from './password.js';
import { seedUsers } from './seed-users.js';

const password = 'a-long-test-password';
const now = new Date('2026-12-28T08:00:00.000Z');

describe('passwords', () => {
  it('accepts the right password and refuses a wrong one', async () => {
    const stored = await hashPassword(password);

    expect(await verifyPassword(password, stored)).toBe(true);
    expect(await verifyPassword('wrong-password', stored)).toBe(false);
  });

  it('never stores the password itself, and never makes the same hash twice', async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);

    expect(first).not.toContain(password);
    expect(first).not.toBe(second);
  });
});

describe('seedUsers', () => {
  it('can run twice without making copies', async () => {
    const db = openDatabase(':memory:');
    await seedUsers(db, password, now);
    await seedUsers(db, password, now);

    expect(db.prepare('SELECT count(*) AS total FROM users').get()?.total).toBe(2);
  });

  it('refuses a short password', async () => {
    const db = openDatabase(':memory:');

    await expect(seedUsers(db, 'short', now)).rejects.toThrow(/at least 12/);
  });
});
