import type { CaseDetail } from '../../../server/src/contracts/api';
import { BANK_IDS } from '../../../server/src/contracts/bank';
import { CASE_STATUSES, type CaseSummary } from '../../../server/src/contracts/case';
import { SHOWCASE_DETAIL, SHOWCASE_SUMMARY, mergeDemoCases } from './data';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBankId(value: unknown): boolean {
  return typeof value === 'string' && (BANK_IDS as readonly string[]).includes(value);
}

function isCaseStatus(value: unknown): boolean {
  return typeof value === 'string' && (CASE_STATUSES as readonly string[]).includes(value);
}

function isCaseSummary(value: unknown): value is CaseSummary {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.code === 'string' &&
    isCaseStatus(value.status) &&
    Number.isInteger(value.amount_kobo) &&
    value.currency === 'NGN' &&
    isBankId(value.sending_bank) &&
    isBankId(value.receiving_bank) &&
    (value.next_deadline_at === null || typeof value.next_deadline_at === 'string') &&
    (value.next_action === null || typeof value.next_action === 'string')
  );
}

function isCaseDetail(value: unknown): value is CaseDetail {
  if (!isRecord(value) || !isRecord(value.case)) return false;
  const c = value.case;
  return (
    typeof c.id === 'string' &&
    typeof c.code === 'string' &&
    isCaseStatus(c.status) &&
    Number.isInteger(c.amount_kobo) &&
    c.currency === 'NGN' &&
    isBankId(c.sending_bank) &&
    isBankId(c.receiving_bank) &&
    Array.isArray(value.events) &&
    Array.isArray(value.drafts)
  );
}

/** Loads public simulated cases. Falls back to the built-in showcase if the API is unreachable. */
export async function fetchDemoCases(): Promise<{ items: CaseSummary[]; fromServer: boolean }> {
  try {
    const response = await fetch('/api/demo/cases');
    if (!response.ok) return { items: [SHOWCASE_SUMMARY], fromServer: false };
    const body: unknown = await response.json().catch(() => null);
    if (!isRecord(body) || !Array.isArray(body.items)) {
      return { items: [SHOWCASE_SUMMARY], fromServer: false };
    }
    const valid = body.items.filter(isCaseSummary);
    return { items: mergeDemoCases(valid), fromServer: true };
  } catch {
    return { items: [SHOWCASE_SUMMARY], fromServer: false };
  }
}

/** Loads one simulated case detail, or null if it does not exist. */
export async function fetchDemoCaseDetail(id: string): Promise<CaseDetail | null> {
  if (id === SHOWCASE_DETAIL.case.id) return SHOWCASE_DETAIL;
  try {
    const response = await fetch(`/api/demo/cases/${encodeURIComponent(id)}`);
    if (!response.ok) return null;
    const body: unknown = await response.json().catch(() => null);
    return isCaseDetail(body) ? body : null;
  } catch {
    return null;
  }
}
