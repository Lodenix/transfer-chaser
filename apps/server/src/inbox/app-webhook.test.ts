import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { Webhook } from 'svix';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { openDatabase } from '../db/database.js';
import type { AgentMailMessage } from './agentmail.js';
import { createSqliteInboxStore } from './sqlite-store.js';
import { createAgentMailWebhookRouter } from './webhook.js';

// A made-up secret in AgentMail's whsec_ format. Not a real key.
const SECRET = `whsec_${Buffer.from('chaser-test-secret-0123456789abc').toString('base64')}`;
const INBOX = 'chaser@agentmail.example';
const AT = '2026-12-30T09:00:00.000Z';

const message: AgentMailMessage = {
  inbox_id: INBOX,
  thread_id: 'thread-1',
  message_id: '<reply-1@bank.example>',
  timestamp: AT,
  from: 'Complaints <complaints@bank.example>',
  to: [INBOX],
  subject: 'RE: Failed transfer CH-0007',
  text: 'We have logged your complaint. Tracking number BK-55210.',
};

// The whole path on the real app: express.json() must not read the body before the signature.
describe('AgentMail webhook in the app', () => {
  let db: DatabaseSync;
  let server: Server;
  let baseUrl: string;
  const pending: Promise<void>[] = [];

  beforeAll(async () => {
    db = openDatabase(':memory:');
    db.exec(`INSERT INTO users (id, email, name, password_hash, consent_at)
      VALUES ('user-1', 'test@example.com', 'Test User', 'hash', '${AT}')`);
    db.exec(`INSERT INTO cases (id, code, owner_id, status, opened_at)
      VALUES ('case-7', 'CH-0007', 'user-1', 'needs_review', '${AT}')`);

    const agentMailWebhook = createAgentMailWebhookRouter({
      secret: SECRET,
      inboxId: INBOX,
      store: createSqliteInboxStore(db),
      fetchMessage: async () => message,
      runLater: (task) => pending.push(task()),
      log: () => {},
    });

    await new Promise<void>((resolve, reject) => {
      server = createApp(db, () => new Date(), { agentMailWebhook }).listen(
        0,
        '127.0.0.1',
        (error) => (error ? reject(error) : resolve()),
      );
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  function post(body: string, secret = SECRET) {
    const at = new Date();
    return fetch(`${baseUrl}/webhooks/agentmail`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'svix-id': 'msg_1',
        'svix-timestamp': String(Math.floor(at.getTime() / 1000)),
        'svix-signature': new Webhook(secret).sign('msg_1', at, body),
      },
      body,
    });
  }

  const body = JSON.stringify({
    type: 'event',
    event_type: 'message.received',
    event_id: 'evt-1',
    message: { inbox_id: INBOX, message_id: message.message_id },
  });

  it('refuses a webhook signed with the wrong secret', async () => {
    const wrong = `whsec_${Buffer.from('some-other-secret-0123456789abcd').toString('base64')}`;

    expect((await post(body, wrong)).status).toBe(401);
  });

  it('files a signed bank reply under its case, once', async () => {
    expect((await post(body)).status).toBe(204);
    expect((await post(body)).status).toBe(204);
    await Promise.all(pending);

    const rows = db.prepare('SELECT case_id, type, actor FROM case_events').all();
    expect(rows).toEqual([{ case_id: 'case-7', type: 'bank_reply_received', actor: 'bank' }]);
  });

  it('needs no login, unlike the case routes', async () => {
    expect((await fetch(`${baseUrl}/api/cases`)).status).toBe(401);
  });
});
