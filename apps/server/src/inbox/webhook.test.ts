import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Webhook } from 'svix';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentMailMessage } from './agentmail.js';
import { createMemoryInboxStore } from './store.js';
import { type AgentMailWebhookDeps, createAgentMailWebhookRouter } from './webhook.js';

// A made-up secret in AgentMail's whsec_ format. Not a real key.
const SECRET = `whsec_${Buffer.from('chaser-test-secret-0123456789abc').toString('base64')}`;
const INBOX = 'lodenix-chaser@agentmail.to';

const message: AgentMailMessage = {
  inbox_id: INBOX,
  thread_id: 'thread-1',
  message_id: '<reply-1@bank.example>',
  timestamp: '2026-12-29T09:00:00.000Z',
  from: 'Complaints <complaints@bank.example>',
  to: [INBOX],
  subject: 'RE: Failed transfer CH-0007',
  text: 'We have logged your complaint. Tracking number BK-55210.',
};

function eventBody(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    type: 'event',
    event_type: 'message.received',
    event_id: 'evt-1',
    message: { inbox_id: INBOX, message_id: message.message_id, subject: message.subject },
    ...overrides,
  });
}

function signed(body: string, at = new Date(), secret = SECRET): Record<string, string> {
  return {
    'content-type': 'application/json',
    'svix-id': 'msg_1',
    'svix-timestamp': String(Math.floor(at.getTime() / 1000)),
    'svix-signature': new Webhook(secret).sign('msg_1', at, body),
  };
}

let server: Server | undefined;

afterEach(async () => {
  await new Promise((resolve) => server?.close(resolve));
  server = undefined;
});

async function start(overrides: Partial<AgentMailWebhookDeps> = {}) {
  const store = createMemoryInboxStore([
    { id: 'case-7', code: 'CH-0007', reference: 'NIP-000012345678', status: 'awaiting_ack' },
  ]);
  const pending: Promise<void>[] = [];
  const fetchMessage = vi.fn(async () => message);
  const onReply = vi.fn(async () => {});
  const logs: string[] = [];

  const app = express();
  app.use(
    '/webhooks/agentmail',
    createAgentMailWebhookRouter({
      secret: SECRET,
      inboxId: INBOX,
      store,
      fetchMessage,
      onReply,
      runLater: (task) => pending.push(task()),
      log: (line) => logs.push(line),
      ...overrides,
    }),
  );
  server = app.listen(0);
  await new Promise((resolve) => server?.once('listening', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhooks/agentmail`;

  const post = (body: string, headers: Record<string, string>) =>
    fetch(url, { method: 'POST', body, headers });
  const settled = () => Promise.all(pending);

  return { store, fetchMessage, onReply, logs, post, settled };
}

describe('POST /webhooks/agentmail', () => {
  it('answers 204, fetches the message and files it under its case', async () => {
    const { store, fetchMessage, onReply, post, settled } = await start();
    const body = eventBody();

    const response = await post(body, signed(body));
    await settled();

    expect(response.status).toBe(204);
    expect(fetchMessage).toHaveBeenCalledWith(INBOX, message.message_id);
    expect(store.replies).toHaveLength(1);
    expect(store.replies[0]?.match).toEqual({ case_id: 'case-7', by: 'code' });
    expect(onReply).toHaveBeenCalledOnce();
  });

  it('rejects a forged signature with 401 and reads nothing', async () => {
    const { fetchMessage, post } = await start();
    const body = eventBody();
    const forged = signed(
      body,
      new Date(),
      `whsec_${Buffer.from('not-our-secret-0123456789abcdef').toString('base64')}`,
    );

    expect((await post(body, forged)).status).toBe(401);
    expect(fetchMessage).not.toHaveBeenCalled();
  });

  it('rejects a body changed after signing', async () => {
    const { post } = await start();
    const headers = signed(eventBody());

    expect((await post(eventBody({ event_id: 'evt-2' }), headers)).status).toBe(401);
  });

  it('rejects a request with no signature headers', async () => {
    const { post } = await start();

    expect((await post(eventBody(), { 'content-type': 'application/json' })).status).toBe(401);
  });

  it('rejects an event signed more than 5 minutes ago', async () => {
    const { post } = await start();
    const body = eventBody();
    const sixMinutesAgo = new Date(Date.now() - 6 * 60 * 1000);

    expect((await post(body, signed(body, sixMinutesAgo))).status).toBe(401);
  });

  it('ignores an event ID it has already seen', async () => {
    const { store, fetchMessage, post, settled } = await start();
    const body = eventBody();

    await post(body, signed(body));
    const again = await post(body, signed(body));
    await settled();

    expect(again.status).toBe(204);
    expect(fetchMessage).toHaveBeenCalledOnce();
    expect(store.replies).toHaveLength(1);
  });

  it('keeps a message once even if it arrives under two event IDs', async () => {
    const { store, onReply, post, settled } = await start();
    const first = eventBody();
    const second = eventBody({ event_id: 'evt-2' });

    await post(first, signed(first));
    await post(second, signed(second));
    await settled();

    expect(store.replies).toHaveLength(1);
    expect(onReply).toHaveBeenCalledOnce();
  });

  it('ignores other event types and other inboxes', async () => {
    const { fetchMessage, post, settled } = await start();
    const sent = eventBody({ event_type: 'message.sent', event_id: 'evt-3' });
    const otherInbox = eventBody({
      event_id: 'evt-4',
      message: { inbox_id: 'someone-else@agentmail.to', message_id: 'x' },
    });

    expect((await post(sent, signed(sent))).status).toBe(204);
    expect((await post(otherInbox, signed(otherInbox))).status).toBe(204);
    await settled();

    expect(fetchMessage).not.toHaveBeenCalled();
  });

  it('keeps an unmatched reply for the user to sort, without calling onReply', async () => {
    const { store, onReply, post, settled } = await start({
      fetchMessage: async () => ({ ...message, subject: 'Hello', text: 'Please call us.' }),
    });
    const body = eventBody();

    await post(body, signed(body));
    await settled();

    expect(store.replies[0]?.match.case_id).toBeNull();
    expect(onReply).not.toHaveBeenCalled();
  });

  it('answers 500 when the event cannot be recorded, so AgentMail retries', async () => {
    const { post } = await start({
      store: {
        claimEvent: async () => {
          throw new Error('database is locked');
        },
        casesForMatching: async () => [],
        saveReply: async () => true,
      },
    });
    const body = eventBody();

    expect((await post(body, signed(body))).status).toBe(500);
  });
});
