import type { CaseDetail } from '../../../server/src/contracts/api';
import type { Case } from '../../../server/src/contracts/case';
import type { Draft } from '../../../server/src/contracts/draft';
import type { CaseEvent } from '../../../server/src/contracts/event';
import rulesFile from '../../../server/src/rules/cbn-2019.json';
import type { Rule, RuleId } from '../../../server/src/rules/types';
import { ACTOR, bankName, formatDateTime, formatMoney, maskAccount } from '../format';

// Section numbers come from the rules engine's own file, so this view can never cite a rule the
// engine does not enforce.
const RULES = rulesFile.rules as Rule[];

const MEANING: Record<RuleId, string> = {
  'cpr-6-3-2-acknowledgement':
    'The bank must acknowledge the complaint and give a tracking number.',
  'cpr-6-4-1-b-no-acknowledgement':
    'With no acknowledgement in this time, the customer may go to the CBN.',
  'annex-d-j019-first-review': 'The bank must decide on a failed transfer to another bank.',
  'annex-d-j019-second-review': 'The bank must finish a second review, or the CBN may step in.',
  'annex-d-f007-first-review': 'The bank must decide on a failed transfer within the same bank.',
  'annex-d-f007-second-review': 'The bank must finish a second review, or the CBN may step in.',
  'cpr-6-3-13-second-review-request': 'The customer may ask for a second review in writing.',
  'cpr-6-4-1-c-cbn-escalation': 'The customer may take the complaint to the CBN.',
};

const STARTS: Partial<Record<Rule['starts_from'], string>> = {
  complaint_sent: 'from the complaint',
  tracking_number_recorded: 'from the acknowledgement',
  second_review_requested: 'from the second-review request',
  bank_reply_received: "from the bank's decision",
};

export const DISCLAIMER =
  'Prepared by Chaser from records the customer confirmed. Not legal advice, and not a promise of a refund.';

export type CbnRule = { id: RuleId; source: string; limit: string; meaning: string };
export type MissedDeadline = { source: string; due_at: string; noticed_at: string };
export type CbnEvidence = { label: string; at: string | null; url: string | null };

export type CbnFile = {
  generated_at: string;
  simulated: boolean;
  /** True only when the bank has run out of time (status cbn_ready). */
  ready: boolean;
  basis: string;
  case: Case;
  missed: MissedDeadline[];
  timeline: CaseEvent[];
  letters: Draft[];
  evidence: CbnEvidence[];
  rules: CbnRule[];
  disclaimer: string;
};

/** A full Nigerian account number (NUBAN) is 10 digits; only the last 4 may ever be shown. */
export function maskAccountNumbers(text: string): string {
  return text.replace(/(?<!\d)\d{6}(\d{4})(?!\d)/g, '••••••$1');
}

/** Only links the app itself serves, or https ones. A bank email cannot plant a javascript: link. */
function safeUrl(url: string | null): string | null {
  if (!url) return null;
  return url.startsWith('/') || url.startsWith('https://') ? url : null;
}

function oldestFirst<T>(items: readonly T[], at: (item: T) => string): T[] {
  return [...items].sort((a, b) => Date.parse(at(a)) - Date.parse(at(b)));
}

function limitText({ amount, unit }: Rule['limit']): string {
  const word = unit === 'hours' ? 'hour' : unit === 'days' ? 'day' : 'working day';
  return `${amount} ${word}${amount === 1 ? '' : 's'}`;
}

function reviewCode(c: Case): string {
  return c.transfer_type === 'same_bank' ? 'F007' : 'J019';
}

function basisFor(c: Case): { ready: boolean; basis: string } {
  if (c.status === 'closed') {
    return {
      ready: false,
      basis:
        c.closed_reason === 'credited'
          ? 'This case is closed: the customer confirmed the money arrived. It does not need to go to the CBN.'
          : 'The customer withdrew this case. It does not need to go to the CBN.',
    };
  }
  if (c.status !== 'cbn_ready') {
    return {
      ready: false,
      basis:
        'Preview only. The bank still has time to answer under its current deadline, so this file is not ready to send to the CBN yet.',
    };
  }
  return {
    ready: true,
    basis:
      c.tracking_number === null
        ? 'The bank did not acknowledge the complaint within 3 days of it being sent. Section 6.4.1(b) of the CBN Consumer Protection Regulations 2019 lets the customer take it to the CBN.'
        : `The bank did not resolve the complaint after its first and second review, in the time Annexure D (${reviewCode(c)}) of the CBN Consumer Protection Regulations 2019 allows.`,
  };
}

/** Masks every free-text field, whoever built the file. */
function masked(file: CbnFile): CbnFile {
  return {
    ...file,
    timeline: file.timeline.map((e) => ({ ...e, text: maskAccountNumbers(e.text) })),
    letters: file.letters.map((d) => ({
      ...d,
      subject: maskAccountNumbers(d.subject),
      body: maskAccountNumbers(d.body),
    })),
    evidence: file.evidence.map((item) => ({
      ...item,
      label: maskAccountNumbers(item.label),
      url: safeUrl(item.url),
    })),
  };
}

/**
 * The CBN file for a case, built from its record. Pure: `now` is passed in, inputs are not changed.
 * `alertUrl` is where the uploaded alert can be opened; the demo has none.
 */
export function buildCbnFile(
  detail: CaseDetail,
  now: Date,
  options: { simulated?: boolean; alertUrl?: string | null } = {},
): CbnFile {
  const c = detail.case;
  const timeline = oldestFirst(detail.events, (e) => e.at);

  const missed = timeline.flatMap((e): MissedDeadline[] => {
    if (e.type !== 'deadline_passed') return [];
    const rule = RULES.find((r) => r.id === e.data?.rule_id);
    if (!rule) return [];
    const due = e.data?.due_at;
    return [
      { source: rule.source, due_at: typeof due === 'string' ? due : e.at, noticed_at: e.at },
    ];
  });

  const alert = timeline.find((e) => e.type === 'alert_uploaded');
  const evidence: CbnEvidence[] = [
    ...(alert
      ? [
          {
            label: options.simulated
              ? 'Debit alert (simulated sample)'
              : 'Debit alert the customer uploaded',
            at: alert.at,
            url: options.alertUrl ?? null,
          },
        ]
      : []),
    ...timeline
      .filter((e) => e !== alert && (e.evidence_url !== null || e.type === 'bank_reply_received'))
      .map((e) => ({ label: e.text, at: e.at, url: e.evidence_url })),
    ...(c.box_folder_id
      ? [{ label: `Evidence folder in Box (${c.box_folder_id})`, at: null, url: null }]
      : []),
  ];

  return masked({
    generated_at: now.toISOString(),
    simulated: options.simulated ?? false,
    ...basisFor(c),
    case: c,
    missed,
    timeline,
    letters: oldestFirst(detail.drafts, (d) => d.created_at),
    evidence,
    rules: RULES.filter(
      (r) => !r.applies_to.transfer_type || r.applies_to.transfer_type === c.transfer_type,
    ).map((r) => ({
      id: r.id,
      source: r.source,
      limit: [limitText(r.limit), STARTS[r.starts_from]].filter(Boolean).join(' '),
      meaning: MEANING[r.id],
    })),
    disclaimer: DISCLAIMER,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function allHave(value: unknown, keys: string[]): boolean {
  return (
    Array.isArray(value) &&
    value.every((item) => isRecord(item) && keys.every((key) => typeof item[key] === 'string'))
  );
}

/**
 * Reads `{ cbn_file }` from the server, once it builds the file itself. Anything that does not
 * look right gives null, so the caller builds the file from the case instead.
 */
export function parseCbnFileResponse(raw: unknown): CbnFile | null {
  const file = isRecord(raw) ? raw.cbn_file : undefined;
  if (!isRecord(file) || !isRecord(file.case)) return null;
  const c = file.case;
  const ok =
    typeof file.generated_at === 'string' &&
    typeof file.simulated === 'boolean' &&
    typeof file.ready === 'boolean' &&
    typeof file.basis === 'string' &&
    typeof file.disclaimer === 'string' &&
    typeof c.code === 'string' &&
    typeof c.status === 'string' &&
    Number.isInteger(c.amount_kobo) &&
    allHave(file.timeline, ['at', 'text', 'actor']) &&
    allHave(file.letters, ['kind', 'to_address', 'subject', 'body', 'created_at']) &&
    allHave(file.evidence, ['label']) &&
    allHave(file.missed, ['source', 'due_at']) &&
    allHave(file.rules, ['source', 'limit', 'meaning']);
  return ok ? masked(file as CbnFile) : null;
}

export const LETTER_KIND: Record<Draft['kind'], string> = {
  complaint: 'Complaint',
  follow_up: 'Follow-up',
  second_review: 'Second-review request',
  cbn_file: 'Letter to the CBN',
};

/** The transfer facts, in the order the CBN reads them. */
export function transferFacts(c: Case): [string, string][] {
  return [
    ['Amount', formatMoney(c.amount_kobo)],
    [
      'Kind of transfer',
      c.transfer_type === 'same_bank' ? 'Within the same bank' : 'To another bank',
    ],
    ['Sending bank', bankName(c.sending_bank)],
    ['Receiving bank', `${bankName(c.receiving_bank)}, account ${maskAccount(c.recipient_last4)}`],
    ['Date and time of transfer', `${formatDateTime(c.transfer_time)} (Lagos)`],
    ['Transaction reference', c.reference],
    ['Bank tracking number', c.tracking_number ?? 'The bank did not give one'],
    ['Case opened', `${formatDateTime(c.opened_at)} (Lagos)`],
  ];
}

/** The whole file as plain text, to paste into an email or the CBN's complaint form. */
export function cbnFileText(file: CbnFile): string {
  const c = file.case;
  const lines = [
    ...(file.simulated ? ['SIMULATED: made-up data for the demo.', ''] : []),
    `CBN ESCALATION FILE: ${c.code}`,
    `Prepared ${formatDateTime(file.generated_at)} (Lagos)`,
    ...(file.ready ? [] : ['PREVIEW: not ready to send to the CBN yet.']),
    '',
    'WHY THIS GOES TO THE CBN',
    file.basis,
    ...file.missed.map((m) => `- Missed: ${m.source}, due ${formatDateTime(m.due_at)}`),
    '',
    'THE TRANSFER',
    ...transferFacts(c).map(([label, value]) => `${label}: ${value}`),
    '',
    'TIMELINE (Lagos time)',
    ...(file.timeline.length === 0 ? ['Nothing recorded yet.'] : []),
    ...file.timeline.map(
      (e, i) => `${i + 1}. ${formatDateTime(e.at)}, ${ACTOR[e.actor]}: ${e.text}`,
    ),
    '',
    'LETTERS',
    ...(file.letters.length === 0 ? ['No letters yet.'] : []),
    ...file.letters.flatMap((d) => [
      `${LETTER_KIND[d.kind]}, ${d.approved_at ? `approved ${formatDateTime(d.approved_at)}` : 'not approved yet'}`,
      `To: ${d.to_address || 'No checked address for this bank'}`,
      `Subject: ${d.subject}`,
      d.body,
      '',
    ]),
    'EVIDENCE',
    ...(file.evidence.length === 0 ? ['None recorded.'] : []),
    ...file.evidence.map(
      (item) => `- ${item.label}${item.at ? `, ${formatDateTime(item.at)}` : ''}`,
    ),
    '',
    'RULES RELIED ON',
    ...file.rules.map((r) => `- ${r.source}: ${r.limit}. ${r.meaning}`),
    '',
    file.disclaimer,
  ];
  return lines.join('\n');
}
