import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { seedUsers } from './auth/seed-users.js';
import { sampleCaseDetails } from './cases/sample-case-details.js';
import { sampleCases } from './cases/sample-cases.js';
import { seedCases } from './cases/seed-cases.js';
import { openDatabase } from './db/database.js';

const password = 'a-long-test-password';

describe('server', () => {
  let server: Server;
  let baseUrl: string;
  let now = new Date('2026-12-28T08:00:00.000Z');

  beforeAll(async () => {
    const db = openDatabase(':memory:');
    await seedUsers(db, password, now);
    seedCases(db);

    await new Promise<void>((resolve, reject) => {
      server = createApp(db, () => now).listen(0, '127.0.0.1', (error) =>
        error ? reject(error) : resolve(),
      );
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const sendLogin = (body: string) =>
    fetch(`${baseUrl}/api/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });

  async function logIn(email = 'musa@example.com'): Promise<string> {
    const response = await sendLogin(JSON.stringify({ email, password }));
    return response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
  }

  it('answers GET /api/health with 200', async () => {
    const response = await fetch(`${baseUrl}/api/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('answers an unknown route with 404', async () => {
    const response = await fetch(`${baseUrl}/api/nothing-here`);

    expect(response.status).toBe(404);
  });

  it('shows the demo cases without a login', async () => {
    const response = await fetch(`${baseUrl}/api/demo/cases`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: sampleCases });
  });

  it('refuses the real cases without a login', async () => {
    for (const path of ['/api/cases', '/api/cases/case-1']) {
      const response = await fetch(baseUrl + path);

      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: 'unauthenticated' } });
    }
  });

  it('shows one case in full after a login', async () => {
    const headers = { cookie: await logIn() };
    const response = await fetch(`${baseUrl}/api/cases/case-1`, { headers });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(sampleCaseDetails[0]);
  });

  it("answers 404 for another user's case", async () => {
    const headers = { cookie: await logIn('ada@example.com') };
    const response = await fetch(`${baseUrl}/api/cases/case-1`, { headers });

    expect(response.status).toBe(404);
  });

  it('answers 404 for a case that does not exist', async () => {
    const headers = { cookie: await logIn() };
    const response = await fetch(`${baseUrl}/api/cases/case-999`, { headers });

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'not_found' } });
  });

  it('sends a protected cookie and never the password hash', async () => {
    const response = await sendLogin(JSON.stringify({ email: 'musa@example.com', password }));
    const cookie = response.headers.getSetCookie()[0];

    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(await response.json()).toEqual({
      user: { id: 'user-1', email: 'musa@example.com', name: 'Musa Test' },
    });
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await sendLogin(JSON.stringify({ email: 'musa@example.com', password: 'nope' }));
    const unknown = await sendLogin(JSON.stringify({ email: 'nobody@example.com', password }));

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it('refuses a login with missing or broken input', async () => {
    expect((await sendLogin('{}')).status).toBe(400);
    expect((await sendLogin('{broken')).status).toBe(400);
  });

  it('stops working after a logout', async () => {
    const headers = { cookie: await logIn() };
    const logout = await fetch(`${baseUrl}/api/session`, { method: 'DELETE', headers });
    const after = await fetch(`${baseUrl}/api/session`, { headers });

    expect(logout.status).toBe(204);
    expect(after.status).toBe(401);
  });

  it('stops working after 7 days', async () => {
    const headers = { cookie: await logIn() };
    now = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const response = await fetch(`${baseUrl}/api/session`, { headers });

    expect(response.status).toBe(401);
  });
});
