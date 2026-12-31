import type { DatabaseSync } from 'node:sqlite';
import { Router, type Response } from 'express';
import type { User } from '../contracts/user.js';
import { sendError } from '../errors.js';
import { findCaseDetail, listCases } from './store.js';

// requireUser runs before these routes and saves the logged-in user here.
const currentUser = (res: Response) => res.locals.user as User;

export function createCasesRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ items: listCases(db, currentUser(res).id) });
  });

  router.get('/:id', (req, res) => {
    const detail = findCaseDetail(db, currentUser(res).id, req.params.id);
    if (!detail) return sendError(res, 'not_found', 'We could not find that case.');

    res.json(detail);
  });

  return router;
}
