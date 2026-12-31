import type { DatabaseSync } from 'node:sqlite';
import express, { type Express } from 'express';
import { createSessionRouter, requireUser } from './auth/routes.js';
import { createDemoCasesRouter } from './cases/demo-routes.js';
import { createCasesRouter } from './cases/routes.js';
import { handleError } from './errors.js';

// Built separately from index.ts so tests can use the app without a fixed port.
export function createApp(db: DatabaseSync, now: () => Date = () => new Date()): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/session', createSessionRouter(db, now));

  // Public, with made-up data only.
  app.use('/api/demo/cases', createDemoCasesRouter());
  app.use('/api/cases', requireUser(db, now), createCasesRouter(db));
  app.use(handleError);

  return app;
}
