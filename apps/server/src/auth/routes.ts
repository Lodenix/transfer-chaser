import type { DatabaseSync } from 'node:sqlite';
import { Router, type CookieOptions, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import type { User } from '../contracts/user.js';
import { sendError } from '../errors.js';
import { verifyPassword } from './password.js';
import { SESSION_LENGTH_MS, createSession, deleteSession, findSessionUser } from './sessions.js';

const COOKIE = 'session';
const COOKIE_OPTIONS: CookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };

// Checked when the email is unknown, so both kinds of failure take the same time.
const NO_USER_HASH = `${'0'.repeat(32)}:${'0'.repeat(128)}`;

const loginSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
});

function readToken(req: Request): string | null {
  const match = req.headers.cookie?.match(/(?:^|;\s*)session=([a-f0-9]{64})(?:;|$)/);
  return match?.[1] ?? null;
}

export function requireUser(db: DatabaseSync, now: () => Date): RequestHandler {
  return (req, res, next) => {
    const token = readToken(req);
    const user = token ? findSessionUser(db, token, now()) : null;
    if (!user) return sendError(res, 'unauthenticated', 'Please log in first.');

    res.locals.user = user;
    next();
  };
}

export function createSessionRouter(db: DatabaseSync, now: () => Date): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const input = loginSchema.safeParse(req.body);
    if (!input.success) {
      return sendError(res, 'invalid_field', 'Enter your email and password.');
    }

    const row = db
      .prepare('SELECT id, email, name, password_hash FROM users WHERE email = ?')
      .get(input.data.email);
    const correct = await verifyPassword(
      input.data.password,
      row ? String(row.password_hash) : NO_USER_HASH,
    );
    if (!row || !correct) {
      return sendError(res, 'unauthenticated', 'The email or password is wrong.');
    }

    const user: User = { id: String(row.id), email: String(row.email), name: String(row.name) };
    const token = createSession(db, user.id, now());
    res.cookie(COOKIE, token, { ...COOKIE_OPTIONS, maxAge: SESSION_LENGTH_MS });
    res.json({ user });
  });

  router.get('/', requireUser(db, now), (_req, res) => {
    res.json({ user: res.locals.user });
  });

  router.delete('/', (req, res) => {
    const token = readToken(req);
    if (token) deleteSession(db, token);

    res.clearCookie(COOKIE, COOKIE_OPTIONS);
    res.status(204).end();
  });

  return router;
}
