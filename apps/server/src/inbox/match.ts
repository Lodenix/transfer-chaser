import type { CaseStatus } from '../contracts/case.js';

export type MatchableCase = {
  id: string;
  code: string;
  reference: string | null;
  status: CaseStatus;
};

export type ReplyMatch =
  { case_id: string; by: 'code' | 'reference' } | { case_id: null; by: 'none'; reason: string };

const CASE_CODE = /\bCH-\d{4,}\b/gi;

// Shorter references match too much ordinary text to be trusted on their own.
const MIN_REFERENCE_LENGTH = 8;

function normalise(text: string): string {
  return text.toUpperCase().replace(/[\s-]+/g, '');
}

/**
 * Finds the case a bank email belongs to: by the case code in the subject, then by the transfer
 * reference anywhere in the email, else none, so the user sorts it.
 *
 * The email is untrusted. Matching only decides which case's history it is filed under; it never
 * moves a case, sets a deadline or picks a recipient.
 */
export function matchReply(
  email: { subject: string; text: string },
  cases: readonly MatchableCase[],
): ReplyMatch {
  const byCode = new Map(cases.map((c) => [c.code.toUpperCase(), c]));
  for (const [code] of email.subject.matchAll(CASE_CODE)) {
    const found = byCode.get(code.toUpperCase());
    if (found) return { case_id: found.id, by: 'code' };
  }

  const haystack = normalise(`${email.subject}\n${email.text}`);
  const byReference = cases.filter(
    (c) =>
      c.status !== 'closed' &&
      c.reference !== null &&
      normalise(c.reference).length >= MIN_REFERENCE_LENGTH &&
      haystack.includes(normalise(c.reference)),
  );

  if (byReference.length === 1 && byReference[0]) {
    return { case_id: byReference[0].id, by: 'reference' };
  }
  if (byReference.length > 1) {
    return {
      case_id: null,
      by: 'none',
      reason: 'The email mentions references from several cases.',
    };
  }
  return { case_id: null, by: 'none', reason: 'No case code or transfer reference was found.' };
}
