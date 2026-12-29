import calendar from './holidays-ng.json' with { type: 'json' };

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// Lagos is UTC+1 all year; Nigeria has no daylight saving time.
const LAGOS_OFFSET_MS = HOUR_MS;

const holidays = new Set(calendar.holidays.map((holiday) => holiday.date));

function isWorkingDay(at: Date): boolean {
  // Shifted so the UTC getters read as Lagos time: the bank's day, not the server's.
  const lagos = new Date(at.getTime() + LAGOS_OFFSET_MS);
  const weekday = lagos.getUTCDay();
  return weekday !== 0 && weekday !== 6 && !holidays.has(lagos.toISOString().slice(0, 10));
}

export function addHours(from: Date, hours: number): Date {
  return new Date(from.getTime() + hours * HOUR_MS);
}

export function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * DAY_MS);
}

/** Counts from the day after `from` and keeps the time of day. */
export function addWorkingDays(from: Date, days: number): Date {
  if (!Number.isInteger(days) || days < 0) {
    throw new RangeError(`Working days must be a whole number of 0 or more, got ${days}`);
  }
  let date = from;
  for (let left = days; left > 0;) {
    date = addDays(date, 1);
    if (isWorkingDay(date)) left -= 1;
  }
  return date;
}
