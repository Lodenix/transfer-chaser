import { describe, expect, it } from 'vitest';
import { addWorkingDays } from './calendar.js';
import calendar from './holidays-ng.json' with { type: 'json' };

const add = (from: string, days: number) => addWorkingDays(new Date(from), days).toISOString();

describe('addWorkingDays', () => {
  it.each([
    ['Dec 28 to Dec 31, 2026', '2026-12-28T09:15:00Z', 3, '2026-12-31T09:15:00.000Z'],
    ['across a weekend', '2026-11-06T09:00:00Z', 1, '2026-11-09T09:00:00.000Z'],
    ['across Jan 1 and a weekend', '2026-12-31T09:00:00Z', 1, '2027-01-04T09:00:00.000Z'],
    ['across Christmas and Dec 28', '2026-12-24T09:00:00Z', 1, '2026-12-29T09:00:00.000Z'],
    ['across a two-day Eid holiday', '2026-03-18T09:00:00Z', 1, '2026-03-23T09:00:00.000Z'],
    ['from a Saturday', '2026-11-07T09:00:00Z', 1, '2026-11-09T09:00:00.000Z'],
    ['zero days', '2026-11-07T09:00:00Z', 0, '2026-11-07T09:00:00.000Z'],
  ])('counts %s', (_name, from, days, expected) => {
    expect(add(from, days)).toBe(expected);
  });

  it('uses the Lagos date when it differs from the UTC date', () => {
    // 23:30 UTC on Wednesday is already Thursday Dec 31 in Lagos, so Jan 1 is the next day.
    expect(add('2026-12-30T23:30:00Z', 1)).toBe('2027-01-03T23:30:00.000Z');
  });

  it.each([-1, 1.5, NaN])('refuses %s days', (days) => {
    expect(() => addWorkingDays(new Date('2026-11-06T09:00:00Z'), days)).toThrow(RangeError);
  });
});

describe('holidays-ng.json', () => {
  it('lists real, unique dates in 2026 and 2027, each with a source', () => {
    const dates = calendar.holidays.map((holiday) => holiday.date);

    expect(new Set(dates).size).toBe(dates.length);
    expect(new Set(dates.map((date) => date.slice(0, 4)))).toEqual(new Set(['2026', '2027']));
    for (const { date, name, status, source } of calendar.holidays) {
      expect(new Date(date).toISOString().slice(0, 10)).toBe(date);
      expect(name).not.toBe('');
      expect(['declared', 'expected']).toContain(status);
      expect(source).toMatch(/^https:\/\//);
    }
  });
});
