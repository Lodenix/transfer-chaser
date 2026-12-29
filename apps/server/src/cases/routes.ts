import { Router } from 'express';
import { sampleCases } from './sample-cases.js';

export function createCasesRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ items: sampleCases });
  });

  return router;
}
