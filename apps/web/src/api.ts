import type { ApiError, CaseDetail } from '../../server/src/contracts/api';
import type { CaseSummary } from '../../server/src/contracts/case';
import type { User } from '../../server/src/contracts/user';

export type { CaseDetail, CaseSummary, User };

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
      headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...init.headers },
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
  case: (id: string) => request<CaseDetail>(`/api/cases/${encodeURIComponent(id)}`),
};
