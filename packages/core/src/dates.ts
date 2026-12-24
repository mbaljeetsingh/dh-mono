/** BaniDB's archive of Hukamnamas begins here: the first date any surface opens. */
export const ARCHIVE_START = "2002-01-01";

const IST_OFFSET_MS = 5.5 * 3600_000;

/**
 * The calendar date in Amritsar (IST, UTC+5:30, no daylight saving) at an instant: the
 * calendar the Hukamnama keeps, wherever the reader is.
 */
export function amritsarDate(at: Date): string {
  return new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Past this time in Amritsar, a day's Hukamnama counts as out late. SGPC's usually comes out
 * before 06:00 IST (05:48 on 9 Dec 2026); some mornings it is hours later.
 */
export const LATE_AFTER_IST = "07:00";

/** Out after `LATE_AFTER_IST` on its own Amritsar date (or on a later one). */
export function publishedLate(day: { date: string; publishedAt?: string }): boolean {
  if (!day.publishedAt) return false;
  return Date.parse(day.publishedAt) >= Date.parse(`${day.date}T${LATE_AFTER_IST}:00+05:30`);
}

/**
 * A real calendar date as YYYY-MM-DD. The pattern alone lets 2026-02-30 and 2026-12-00
 * through (and `Date.parse` takes the first), and BaniDB answers 500 for them.
 */
export function isCalendarDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const t = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(date);
}

/** The date `days` after (or before, when negative) an ISO date: "2026-12-01", -1 → "2026-11-30". */
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The dates of a month (`2026-12`) up to `last`, newest first: the calendar's list. */
export function monthDates(month: string, last: string): string[] {
  const dates: string[] = [];
  for (let date = `${month}-01`; date.startsWith(month) && date <= last; date = shiftDate(date, 1))
    dates.unshift(date);
  return dates;
}

/** Dates by their year, in the order given. */
export function datesByYear(dates: readonly string[]): { year: string; dates: string[] }[] {
  const years: { year: string; dates: string[] }[] = [];
  for (const date of dates) {
    const year = date.slice(0, 4);
    if (years.at(-1)?.year !== year) years.push({ year, dates: [] });
    years.at(-1)!.dates.push(date);
  }
  return years;
}
