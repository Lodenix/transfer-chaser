import type { Case } from './case.js';
import type { Draft } from './draft.js';
import type { CaseEvent } from './event.js';

export type CaseDetail = {
  case: Case;
  events: CaseEvent[];
  drafts: Draft[];
};

export type ApiErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'invalid_field'
  | 'upload_rejected'
  | 'transition_not_allowed'
  | 'conflict'
  | 'internal';

export type ApiError = {
  error: { code: ApiErrorCode; message: string; field?: string };
};
