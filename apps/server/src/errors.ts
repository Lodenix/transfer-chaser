import type { NextFunction, Request, Response } from 'express';
import type { ApiError, ApiErrorCode } from './contracts/api.js';

const STATUS: Record<ApiErrorCode, number> = {
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  invalid_field: 400,
  upload_rejected: 422,
  transition_not_allowed: 409,
  conflict: 409,
  internal: 500,
};

export function sendError(res: Response, code: ApiErrorCode, message: string, field?: string) {
  const body: ApiError = { error: { code, message, ...(field ? { field } : {}) } };
  res.status(STATUS[code]).json(body);
}

// Express knows this handles errors because it takes four arguments.
export function handleError(error: unknown, _req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(error);

  if (error instanceof SyntaxError && 'body' in error) {
    return sendError(res, 'invalid_field', 'The request is not valid JSON.');
  }

  console.error(error);
  sendError(res, 'internal', 'Something went wrong. Please try again.');
}
