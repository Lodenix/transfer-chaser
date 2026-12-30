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
export function formatMoney(kobo: number): string {
  return naira.format(kobo / 100);
}

/** "30 Dec 2026, 18:05" in Lagos time. */
export function formatDateTime(iso: string): string {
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

export function bankName(id: BankId): string {
  return BANK_NAMES[id];
}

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
  system: 'Daily check',
};
