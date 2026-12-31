import type { DatabaseSync } from 'node:sqlite';
import express, { type Express, type Router } from 'express';
import { createSessionRouter, requireUser } from './auth/routes.js';
import { extractAlert } from './ai/extract-alert/index.js';
import { createEvidenceFolder } from './cases/evidence.js';
import {
  createCasesRouter,
  createDemoCasesRouter,
  createDraftsRouter,
  type UploadDeps,
} from './cases/routes.js';
import { createCaseStore } from './cases/store.js';
import { handleError } from './errors.js';
import { createWebRouter } from './web.js';

export type AppOptions = {
  /** `POST /webhook/agentmail`. Left out when the webhook secret is not set. */
  agentMailWebhook?: Router;
  /** The case inbox every complaint copies, so the bank's replies reach the case. */
  caseInbox?: string;
  /** Where uploaded alerts are kept. Defaults to `./data/evidence`. */
  evidenceDir?: string;
  /** The alert reader. Defaults to Gemini through the connector; tests pass a fake. */
  readAlert?: UploadDeps['readAlert'];
  /** The built web app (`apps/web/dist`). Left out in tests and when it has not been built. */
  webDir?: string;
};

const DEFAULT_CASE_INBOX = 'lodenix-chaser@agentmail.to';

// Built separately from index.ts so tests can use the app without a fixed port.
export function createApp(
  db: DatabaseSync,
  now: () => Date = () => new Date(),
  options: AppOptions = {},
): Express {
  const app = express();
  app.disable('x-powered-by');

  // Before express.json(): the signature check needs the body exactly as it was sent.
  if (options.agentMailWebhook) app.use('/webhook/agentmail', options.agentMailWebhook);

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/session', createSessionRouter(db, now));

  // Public, with made-up data only.
  app.use('/api/demo/cases', createDemoCasesRouter());

  const store = createCaseStore(db, options.caseInbox ?? DEFAULT_CASE_INBOX);
  const upload: UploadDeps = {
    readAlert: options.readAlert ?? ((file, at) => extractAlert(file, undefined, at)),
    evidence: createEvidenceFolder(options.evidenceDir ?? './data/evidence'),
  };
  app.use('/api/cases', requireUser(db, now), createCasesRouter(store, now, upload));
  app.use('/api/drafts', requireUser(db, now), createDraftsRouter(store, now));

  // After every API route, so an unknown `/api/...` path still answers 404 as JSON.
  if (options.webDir) app.use(createWebRouter(options.webDir));

  app.use(handleError);

  return app;
}
