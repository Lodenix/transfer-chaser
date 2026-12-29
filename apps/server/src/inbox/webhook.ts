import express, { Router } from 'express';
import { Webhook } from 'svix';
import { type AgentMailMessage, messageText, webhookEventSchema } from './agentmail.js';
import { matchReply } from './match.js';
import type { InboxReply, InboxStore } from './store.js';

// Bank emails can be long. We keep enough to read and summarise, not whole threads.
const MAX_TEXT_LENGTH = 20_000;

export type AgentMailWebhookDeps = {
  /** The whsec_ secret AgentMail gave when the webhook was created. */
  secret: string;
  /** The one case inbox. Events for any other inbox are ignored. */
  inboxId: string;
  store: InboxStore;
  /** Fetches the message through the AgentMail connector. */
  fetchMessage(inboxId: string, messageId: string): Promise<AgentMailMessage>;
  /** Called after a matched reply is kept: summarise it (#10), then run the daily check. */
  onReply?(reply: InboxReply): Promise<void>;
  now?: () => Date;
  /** Runs work after the 204 has been sent. Tests replace it to wait for the work. */
  runLater?: (task: () => Promise<void>) => void;
  log?: (message: string) => void;
};

/**
 * `POST /webhooks/agentmail`, as in docs/contracts/inbox.md:
 * 1. verify the signature before reading the body (401 if it fails),
 * 2. reject events older than 5 minutes and ignore an event ID already seen,
 * 3. answer 204 at once, then
 * 4. fetch the message through the connector and file it under its case.
 */
export function createAgentMailWebhookRouter(deps: AgentMailWebhookDeps): Router {
  const verifier = new Webhook(deps.secret);
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? ((message: string) => console.log(`[inbox] ${message}`));
  const runLater =
    deps.runLater ??
    ((task: () => Promise<void>) => {
      setImmediate(() => {
        task().catch((error: unknown) => log(`processing failed: ${describe(error)}`));
      });
    });

  const router = Router();

  // The signature covers the exact bytes, so the body must stay raw until it is verified.
  router.post('/', express.raw({ type: () => true, limit: '1mb' }), async (req, res) => {
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

    try {
      // Svix checks the HMAC and rejects a timestamp more than 5 minutes from now.
      verifier.verify(body, {
        'svix-id': req.header('svix-id') ?? '',
        'svix-timestamp': req.header('svix-timestamp') ?? '',
        'svix-signature': req.header('svix-signature') ?? '',
      });
    } catch {
      log('rejected a webhook with a bad or old signature');
      res.status(401).end();
      return;
    }

    // Only now, with the signature checked, is the body read.
    let verified: unknown;
    try {
      verified = JSON.parse(body.toString('utf8'));
    } catch {
      verified = undefined;
    }

    const parsed = webhookEventSchema.safeParse(verified);
    if (!parsed.success) {
      log('ignored a signed webhook with an unexpected shape');
      res.status(204).end();
      return;
    }

    const event = parsed.data;
    if (event.event_type !== 'message.received' || !event.message) {
      res.status(204).end();
      return;
    }
    if (event.message.inbox_id !== deps.inboxId) {
      log(`ignored a message for another inbox (${event.message.inbox_id})`);
      res.status(204).end();
      return;
    }

    try {
      if (!(await deps.store.claimEvent(event.event_id, now().toISOString()))) {
        res.status(204).end();
        return;
      }
    } catch (error) {
      // Not claimed, so AgentMail's retry will get another chance.
      log(`could not record event ${event.event_id}: ${describe(error)}`);
      res.status(500).end();
      return;
    }

    const { inbox_id, message_id } = event.message;
    res.status(204).end();
    runLater(() => fileReply(deps, inbox_id, message_id, log));
  });

  return router;
}

async function fileReply(
  deps: AgentMailWebhookDeps,
  inboxId: string,
  messageId: string,
  log: (message: string) => void,
): Promise<void> {
  const message = await deps.fetchMessage(inboxId, messageId);
  const subject = message.subject ?? '';
  const text = messageText(message).slice(0, MAX_TEXT_LENGTH);
  const match = matchReply({ subject, text }, await deps.store.casesForMatching());

  const reply: InboxReply = {
    message_id: message.message_id,
    thread_id: message.thread_id,
    inbox_id: message.inbox_id,
    from: message.from,
    subject,
    text,
    received_at: message.timestamp,
    attachment_count: message.attachments?.length ?? 0,
    match,
  };

  if (!(await deps.store.saveReply(reply))) return;

  log(
    match.by === 'none'
      ? `kept ${message.message_id} as unmatched: ${match.reason}`
      : `filed ${message.message_id} under case ${match.case_id} (by ${match.by})`,
  );

  if (match.case_id && deps.onReply) await deps.onReply(reply);
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error';
}
