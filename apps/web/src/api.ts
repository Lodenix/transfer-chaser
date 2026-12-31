import type { AlertExtraction } from '../../server/src/ai/extract-alert/types';
import type { ApiError, CaseDetail } from '../../server/src/contracts/api';
import type { BankId } from '../../server/src/contracts/bank';
import type { Case, CaseSummary } from '../../server/src/contracts/case';
import type { Draft } from '../../server/src/contracts/draft';
import type { User } from '../../server/src/contracts/user';

export type { AlertExtraction, BankId, Case, CaseDetail, CaseSummary, Draft, User };

/** The fields a user may correct while the case is being checked. */
export type CaseCorrection = Partial<{
  amount_kobo: number;
  transfer_time: string;
  sending_bank: BankId;
  receiving_bank: BankId;
  reference: string;
  recipient_last4: string | null;
}>;

/** What to paste into the user's own email: Chaser never sends for them. */
export type SendInstructions = { to: string; cc: string; subject: string; body: string };

/** An error from the API, with the contract's code and a message a person can read. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiError['error']['code'] | 'network',
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      credentials: 'same-origin',
      // A FormData body sets its own multipart type and boundary.
      headers: {
        ...(typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiRequestError(0, 'network', 'We could not reach Chaser. Check your connection.');
  }

  if (response.status === 204) return undefined as T;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (body as ApiError | null)?.error;
    throw new ApiRequestError(
      response.status,
      error?.code ?? 'internal',
      error?.message ?? 'Something went wrong. Please try again.',
    );
  }
  return body as T;
}

export const api = {
  currentUser: () => request<{ user: User }>('/api/session'),
  logIn: (email: string, password: string) =>
    request<{ user: User }>('/api/session', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logOut: () => request<void>('/api/session', { method: 'DELETE' }),
  cases: () => request<{ items: CaseSummary[] }>('/api/cases'),
  case: (id: string) => request<CaseDetail>(caseUrl(id)),
  alertUrl: (id: string) => `${caseUrl(id)}/alert`,

  upload(file: File) {
    const form = new FormData();
    form.append('alert', file);
    return request<{ case: Case; extraction: AlertExtraction }>('/api/cases', {
      method: 'POST',
      body: form,
    });
  },
  correct: (id: string, fields: CaseCorrection) =>
    request<{ case: Case }>(caseUrl(id), { method: 'PATCH', body: JSON.stringify(fields) }),
  confirm: (id: string) => post<{ case: Case; draft: Draft }>(`${caseUrl(id)}/confirm`),
  markSent: (id: string, sent_at: string) =>
    post<{ case: Case }>(`${caseUrl(id)}/mark-sent`, { sent_at }),
  trackingNumber: (id: string, tracking_number: string) =>
    post<{ case: Case }>(`${caseUrl(id)}/tracking-number`, { tracking_number }),
  secondReview: (id: string) => post<{ case: Case; draft: Draft }>(`${caseUrl(id)}/second-review`),
  bankDecision: (id: string, decided_at: string) =>
    post<{ case: Case }>(`${caseUrl(id)}/bank-decision`, { decided_at }),
  confirmCredit: (id: string, credited_at: string) =>
    post<{ case: Case }>(`${caseUrl(id)}/confirm-credit`, { credited_at }),
  withdraw: (id: string) => post<{ case: Case }>(`${caseUrl(id)}/withdraw`),

  editDraft: (id: string, body: string) =>
    request<{ draft: Draft }>(`/api/drafts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ body }),
    }),
  approveDraft: (id: string) =>
    post<{ draft: Draft; send: SendInstructions }>(`/api/drafts/${encodeURIComponent(id)}/approve`),
};

function caseUrl(id: string): string {
  return `/api/cases/${encodeURIComponent(id)}`;
}

function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) });
}
