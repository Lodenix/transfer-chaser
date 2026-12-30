import { BANKS } from '../banks.js';
import type { Case } from '../contracts/case.js';
import type { User } from '../contracts/user.js';

// Fixed letters built from confirmed fields only. The AI letter writer (#10) can replace the body
// later; the address and the case code in the subject always come from here.

export type Letter = { to_address: string; subject: string; body: string };

const naira = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 2,
});

function lagosTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

function facts(c: Case): string {
  return [
    `Case: ${c.code}`,
    `Amount: ${naira.format(c.amount_kobo / 100)}`,
    `Date and time: ${lagosTime(c.transfer_time)} (Lagos time)`,
    `Transaction reference: ${c.reference}`,
    `Receiving bank: ${BANKS[c.receiving_bank].name}`,
    ...(c.recipient_last4 ? [`Recipient account: ending ${c.recipient_last4}`] : []),
  ].join('\n');
}

/** The first complaint, to the sending bank's checked address. */
export function complaintLetter(c: Case, user: User): Letter {
  const bank = BANKS[c.sending_bank];
  return {
    to_address: bank.complaint_email ?? '',
    subject: `${c.code}: Failed transfer, debited but not credited`,
    body: [
      'Dear Sir or Madam,',
      '',
      `I am writing to complain about a transfer from my ${bank.name} account. My account was debited, but the money did not reach the recipient and has not been returned to me.`,
      '',
      facts(c),
      '',
      'Please reverse the debit or complete the transfer, and send me a complaint tracking number. The CBN Consumer Protection Regulations 2019 (sections 6.2.2 and 6.3.2) require you to acknowledge this complaint within 24 hours.',
      '',
      `Please keep ${c.code} in the subject of every reply.`,
      '',
      'Yours faithfully,',
      user.name,
    ].join('\n'),
  };
}

/** The request for a second review, once the first decision is missed or refused. */
export function secondReviewLetter(c: Case, user: User): Letter {
  const bank = BANKS[c.sending_bank];
  return {
    to_address: bank.complaint_email ?? '',
    subject: `${c.code}: Request for a second review (tracking number ${c.tracking_number ?? 'not given'})`,
    body: [
      'Dear Sir or Madam,',
      '',
      `My complaint about the failed transfer below has not been resolved. Under section 6.3.13 of the CBN Consumer Protection Regulations 2019, I ask for a second review.`,
      '',
      facts(c),
      ...(c.tracking_number ? [`Complaint tracking number: ${c.tracking_number}`] : []),
      '',
      `Please keep ${c.code} in the subject of every reply.`,
      '',
      'Yours faithfully,',
      user.name,
    ].join('\n'),
  };
}
