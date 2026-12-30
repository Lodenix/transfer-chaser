import { Router } from 'express';
import type { ApiError } from '../contracts/api.js';
import { sampleCaseDetails } from './sample-case-details.js';
import { sampleCases } from './sample-cases.js';

export function createCasesRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ items: sampleCases });
  });

  router.get('/:id', (req, res) => {
    const detail = sampleCaseDetails.find((item) => item.case.id === req.params.id);

    if (!detail) {
      const body: ApiError = {
        error: { code: 'not_found', message: 'We could not find that case.' },
      };
      res.status(404).json(body);
      return;
    }

    res.json(detail);
  });

  return router;
}
