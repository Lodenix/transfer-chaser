import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './password.js';

const TEST_USERS = [
  { id: 'user-1', email: 'musa@example.com', name: 'Musa Test' },
  { id: 'user-2', email: 'ada@example.com', name: 'Ada Test' },
];

export async function seedUsers(db: DatabaseSync, password: string, now: Date): Promise<number> {
  if (password.length < 12) throw new Error('SEED_PASSWORD must have at least 12 characters.');

  const save = db.prepare(`
    INSERT INTO users (id, email, name, password_hash, consent_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET password_hash = excluded.password_hash
  `);

  for (const user of TEST_USERS) {
    save.run(user.id, user.email, user.name, await hashPassword(password), now.toISOString());
  }

  return TEST_USERS.length;
}
