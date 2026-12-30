import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { BANK_IDS } from '../contracts/bank.js';
import type { User } from '../contracts/user.js';
import { sendError } from '../errors.js';
import { sampleCaseDetails } from './sample-case-details.js';
import { sampleCases } from './sample-cases.js';
import { CaseActionError, type CaseStore } from './store.js';

const isoTime = z.iso.datetime({ offset: true });

const correctionSchema = z
  .object({
    amount_kobo: z.number().int().positive(),
    transfer_time: isoTime,
    sending_bank: z.enum(BANK_IDS),
    receiving_bank: z.enum(BANK_IDS),
    reference: z.string().trim().min(1).max(100),
    recipient_last4: z
      .string()
      .regex(/^\d{4}$/)
      .nullable(),
  })
  .partial()
  .strict();

const sentSchema = z.object({ sent_at: isoTime });
const trackingSchema = z.object({ tracking_number: z.string().trim().min(1).max(100) });
const decisionSchema = z.object({ decided_at: isoTime });
const creditSchema = z.object({ credited_at: isoTime });
const draftSchema = z.object({ body: z.string().trim().min(1).max(20_000) });

const FIELD_MESSAGES: Record<string, string> = {
  amount_kobo: 'Enter the amount in kobo, as a whole number above 0.',
  transfer_time: 'Enter the date and time of the transfer.',
  sending_bank: 'Choose the sending bank from the list.',
  receiving_bank: 'Choose the receiving bank from the list.',
  reference: 'Enter the reference from the alert.',
  recipient_last4: 'Enter only the last 4 digits of the account number.',
  sent_at: 'Enter the date and time you sent the complaint.',
  tracking_number: 'Enter the tracking number the bank gave you.',
  decided_at: 'Enter the date of the bank decision.',
  credited_at: 'Enter the date the money arrived.',
  body: 'The letter cannot be empty.',
};

/** Parses a body with zod, or answers 400 naming the first bad field. */
function parse<T>(schema: z.ZodType<T>, req: Request, res: Response): T | undefined {
  const result = schema.safeParse(req.body ?? {});
  if (result.success) return result.data;
  const field = String(result.error.issues[0]?.path[0] ?? '');
  sendError(
    res,
    'invalid_field',
    FIELD_MESSAGES[field] ?? 'Some of these details are not valid.',
    field || undefined,
  );
  return undefined;
}

/** Runs an action and turns a refused one into the contract's error body. */
function act(work: (req: Request, res: Response, user: User) => void): RequestHandler {
  return (req, res, next) => {
    try {
      work(req, res, res.locals.user as User);
    } catch (error) {
      if (error instanceof CaseActionError) {
        sendError(res, error.code, error.message, error.field);
      } else {
        next(error);
      }
    }
  };
}

const idOf = (req: Request) => String(req.params.id);

/** `/api/cases`: the logged-in user's own cases. */
export function createCasesRouter(store: CaseStore, now: () => Date): Router {
  const router = Router();

  router.get(
    '/',
    act((_req, res, user) => res.json({ items: store.list(user.id) })),
  );

  router.get(
    '/:id',
    act((req, res, user) => res.json(store.detail(user.id, idOf(req)))),
  );

  router.patch(
    '/:id',
    act((req, res, user) => {
      const fields = parse(correctionSchema, req, res);
      if (fields) res.json({ case: store.correct(user.id, idOf(req), fields, now()) });
    }),
  );

  router.post(
    '/:id/confirm',
    act((req, res, user) => res.json(store.confirm(user, idOf(req), now()))),
  );

  router.post(
    '/:id/mark-sent',
    act((req, res, user) => {
      const body = parse(sentSchema, req, res);
      if (body) res.json({ case: store.markSent(user.id, idOf(req), body.sent_at, now()) });
    }),
  );

  router.post(
    '/:id/tracking-number',
    act((req, res, user) => {
      const body = parse(trackingSchema, req, res);
      if (body) {
        const c = store.recordTrackingNumber(user.id, idOf(req), body.tracking_number, now());
        res.json({ case: c });
      }
    }),
  );

  router.post(
    '/:id/second-review',
    act((req, res, user) => res.json(store.requestSecondReview(user, idOf(req), now()))),
  );

  router.post(
    '/:id/bank-decision',
    act((req, res, user) => {
      const body = parse(decisionSchema, req, res);
      if (body) {
        res.json({ case: store.recordBankDecision(user.id, idOf(req), body.decided_at, now()) });
      }
    }),
  );

  router.post(
    '/:id/confirm-credit',
    act((req, res, user) => {
      const body = parse(creditSchema, req, res);
      if (body) {
        res.json({ case: store.close(user.id, idOf(req), 'credited', body.credited_at, now()) });
      }
    }),
  );

  router.post(
    '/:id/withdraw',
    act((req, res, user) => {
      const at = now();
      res.json({ case: store.close(user.id, idOf(req), 'withdrawn', at.toISOString(), at) });
    }),
  );

  return router;
}

/** `/api/drafts`: letters on the user's own cases. */
export function createDraftsRouter(store: CaseStore, now: () => Date): Router {
  const router = Router();

  router.patch(
    '/:id',
    act((req, res, user) => {
      const body = parse(draftSchema, req, res);
      if (body) res.json({ draft: store.editDraft(user.id, idOf(req), body.body) });
    }),
  );

  router.post(
    '/:id/approve',
    act((req, res, user) => res.json(store.approveDraft(user, idOf(req), now()))),
  );

  return router;
}

/** `/api/demo/cases`: public, made-up data only. */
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
