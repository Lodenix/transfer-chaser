import { Router } from 'express';
import { sendError } from '../errors.js';
import { sampleCaseDetails } from './sample-case-details.js';
import { sampleCases } from './sample-cases.js';

export function createDemoCasesRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ items: sampleCases });
  });

  router.get('/:id', (req, res) => {
    const detail = sampleCaseDetails.find((item) => item.case.id === req.params.id);
    if (!detail) return sendError(res, 'not_found', 'We could not find that case.');

    res.json(detail);
  });

  return router;
}
