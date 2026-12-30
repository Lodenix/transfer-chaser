import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDueIn, formatMoney, maskAccount } from './format';

describe('format', () => {
  it('shows kobo as naira', () => {
    expect(formatMoney(2_000_000)).toBe('₦20,000.00');
    expect(formatMoney(55)).toBe('₦0.55');
  });

  it('shows times in Lagos, whatever the computer is set to', () => {
    // 23:30 UTC is already the next day in Lagos (UTC+1).
    expect(formatDateTime('2026-12-31T23:30:00.000Z')).toBe('1 Jan 2027, 00:30');
  });

  it('says how far away a deadline is', () => {
    const now = new Date('2026-12-30T12:00:00Z');
    expect(formatDueIn('2026-12-30T17:00:00Z', now)).toBe('in 5 hours');
    expect(formatDueIn('2026-12-30T12:20:00Z', now)).toBe('in 1 hour');
    expect(formatDueIn('2027-01-02T12:00:00Z', now)).toBe('in 3 days');
    expect(formatDueIn('2026-12-28T12:00:00Z', now)).toBe('2 days ago');
  });

  it('never shows more than the last four digits of an account', () => {
    expect(maskAccount('1234')).toBe('•••• 1234');
    expect(maskAccount(null)).toBe('Not shown');
  });
});
