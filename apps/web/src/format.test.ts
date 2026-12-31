import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatDueIn,
  formatMoney,
  fromLagosInput,
  maskAccount,
  nairaInput,
  parseNaira,
  toLagosInput,
} from './format';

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

  it('reads naira typed by a person into whole kobo', () => {
    expect(parseNaira('20,000.50')).toBe(2_000_050);
    expect(parseNaira('₦ 5000')).toBe(500_000);
    expect(parseNaira('0.1')).toBe(10);
    expect(parseNaira('0')).toBeNull();
    expect(parseNaira('12.345')).toBeNull();
    expect(parseNaira('ten')).toBeNull();
    expect(nairaInput(2_000_005)).toBe('20000.05');
  });

  it('turns Lagos form times into UTC and back', () => {
    expect(fromLagosInput('2026-12-30T08:05')).toBe('2026-12-30T07:05:00.000Z');
    expect(toLagosInput('2026-12-31T23:30:00.000Z')).toBe('2027-01-01T00:30');
    expect(toLagosInput(null)).toBe('');
  });
});
