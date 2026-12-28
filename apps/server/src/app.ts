import express, { type Express } from 'express';

// Built separately from index.ts so tests can use the app without a fixed port.
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
