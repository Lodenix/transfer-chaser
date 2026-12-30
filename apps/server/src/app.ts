import type { DatabaseSync } from 'node:sqlite';
import express, { type Express, type Router } from 'express';
import { createSessionRouter, requireUser } from './auth/routes.js';
import { createCasesRouter } from './cases/routes.js';
import { handleError } from './errors.js';

export type AppOptions = {
  /** `POST /webhooks/agentmail`. Left out when the webhook secret is not set. */
  agentMailWebhook?: Router;
};

// Built separately from index.ts so tests can use the app without a fixed port.
export function createApp(
  db: DatabaseSync,
  now: () => Date = () => new Date(),
  options: AppOptions = {},
): Express {
  const app = express();
  app.disable('x-powered-by');

  // Before express.json(): the signature check needs the body exactly as it was sent.
  if (options.agentMailWebhook) app.use('/webhooks/agentmail', options.agentMailWebhook);

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/session', createSessionRouter(db, now));

  // Public, with made-up data only.
  app.use('/api/demo/cases', createCasesRouter());
  app.use('/api/cases', requireUser(db, now), createCasesRouter());

  app.use(handleError);

  return app;
}
