import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { User } from '../contracts/user.js';

export const SESSION_LENGTH_MS = 7 * 24 * 60 * 60 * 1000;

// Only a hash is stored, so a stolen database cannot be used to log in.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function createSession(db: DatabaseSync, userId: string, now: Date): string {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(now.getTime() + SESSION_LENGTH_MS).toISOString();

  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    hashToken(token),
    userId,
    expiresAt,
  );

  return token;
}

export function findSessionUser(db: DatabaseSync, token: string, now: Date): User | null {
  const row = db
    .prepare(
      `SELECT users.id, users.email, users.name FROM sessions
       JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
    )
    .get(hashToken(token), now.toISOString());

  return row ? { id: String(row.id), email: String(row.email), name: String(row.name) } : null;
}

export function deleteSession(db: DatabaseSync, token: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}
