import type { BankId } from '../../server/src/contracts/bank';
import type { CaseStatus } from '../../server/src/contracts/case';
import type { EventActor } from '../../server/src/contracts/event';

// Everything is stored in UTC and shown in Lagos time (AGENTS.md).
const LAGOS = 'Africa/Lagos';

const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 2,
});

/** 2000000 kobo → "₦20,000.00". Money is kept in whole kobo, never as a float. */
export function formatMoney(kobo: number | null): string {
  return kobo === null ? 'Not read yet' : naira.format(kobo / 100);
}

/** Lagos is UTC+1 all year (no daylight saving), so a form's local time converts exactly. */
const LAGOS_OFFSET_MS = 60 * 60 * 1000;

/** An ISO time as a `datetime-local` input value in Lagos time: "2026-12-30T08:05". */
export function toLagosInput(iso: string | null): string {
  if (!iso) return '';
  return new Date(Date.parse(iso) + LAGOS_OFFSET_MS).toISOString().slice(0, 16);
}

/** A `datetime-local` value typed in Lagos time, as an ISO time in UTC. */
export function fromLagosInput(value: string): string {
  return new Date(`${value}:00+01:00`).toISOString();
}

/** "30 Dec 2026, 18:05" in Lagos time. */
export function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not read yet';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: LAGOS,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

/** "Wed 31 Dec" in Lagos time. */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: LAGOS,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

/** How far away a deadline is, in words: "in 3 days", "in 5 hours", "2 days ago". */
export function formatDueIn(iso: string, now: Date): string {
  const hours = (Date.parse(iso) - now.getTime()) / 3_600_000;
  const past = hours < 0;
  const size = Math.abs(hours);
  const amount =
    size >= 48 ? `${Math.round(size / 24)} days` : `${Math.max(1, Math.round(size))} hours`;
  const text = amount.startsWith('1 ') ? amount.slice(0, -1) : amount;
  return past ? `${text} ago` : `in ${text}`;
}

/** True once a deadline has gone by. */
export function isPast(iso: string, now: Date): boolean {
  return Date.parse(iso) <= now.getTime();
}

/** Account numbers never show more than their last four digits. */
export function maskAccount(last4: string | null): string {
  return last4 ? `•••• ${last4}` : 'Not shown';
}

const BANK_NAMES: Record<BankId, string> = {
  access: 'Access Bank',
  fcmb: 'FCMB',
  fidelity: 'Fidelity Bank',
  firstbank: 'First Bank',
  gtbank: 'GTBank',
  kuda: 'Kuda',
  moniepoint: 'Moniepoint',
  opay: 'OPay',
  palmpay: 'PalmPay',
  providus: 'Providus Bank',
  sterling: 'Sterling Bank',
  uba: 'UBA',
  union: 'Union Bank',
  wema: 'Wema Bank',
  zenith: 'Zenith Bank',
};

export function bankName(id: BankId | null): string {
  return id ? BANK_NAMES[id] : 'Not read yet';
}

/** The banks for a dropdown, by name. */
export const BANK_OPTIONS = (Object.entries(BANK_NAMES) as [BankId, string][]).sort((a, b) =>
  a[1].localeCompare(b[1]),
);

export type Tone = 'neutral' | 'active' | 'warn' | 'done';

export const STATUS: Record<CaseStatus, { label: string; tone: Tone }> = {
  needs_review: { label: 'Check details', tone: 'warn' },
  ready_to_send: { label: 'Ready to send', tone: 'warn' },
  awaiting_ack: { label: 'Waiting for the bank', tone: 'active' },
  first_review: { label: 'Bank reviewing', tone: 'active' },
  second_review: { label: 'Second review', tone: 'active' },
  cbn_ready: { label: 'Ready for CBN', tone: 'warn' },
  closed: { label: 'Closed', tone: 'done' },
};

export const ACTOR: Record<EventActor, string> = {
  user: 'You',
  agent: 'Chaser',
  bank: 'Bank',
  system: 'Deadline rules',
};

/** "20,000.50" → 2000050 kobo, without floats. Null when it is not an amount. */
export function parseNaira(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.replace(/[₦,\s]/g, ''));
  if (!match) return null;
  const kobo = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return kobo > 0 && Number.isSafeInteger(kobo) ? kobo : null;
}

/** 2000050 kobo → "20000.50", for an input box. */
export function nairaInput(kobo: number | null): string {
  if (kobo === null) return '';
  return `${Math.floor(kobo / 100)}.${String(kobo % 100).padStart(2, '0')}`;
}
