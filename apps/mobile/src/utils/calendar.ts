/**
 * The Calendar tab's month view (blueprint screen 11): weeks Monday first, as
 * the mockup draws them, and the days of SGPC's Jantri marked on it.
 *
 * Dates are YYYY-MM-DD strings throughout and built from their parts, never
 * through the phone's time zone (see format-date.ts).
 */
import {
  type Day,
  dayLabel,
  type DayName,
  type DaySummary,
  daySummary,
  monthDates,
  type Observance,
  observancesBetween,
  observancesOn as coreObservancesOn,
} from "@dh/core";

export type { Observance, ObservanceKind } from "@dh/core";

const pad = (n: number) => String(n).padStart(2, "0");

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export interface Month {
  year: number;
  /** 1–12. */
  month: number;
}

export function monthOf(date: string): Month {
  const [year, month] = date.split("-").map(Number) as [number, number];
  return { year, month };
}

/** "2026-12", as the site names a month. */
export function isoMonth({ year, month }: Month): string {
  return `${year}-${pad(month)}`;
}

export function addMonths({ year, month }: Month, n: number): Month {
  const i = year * 12 + (month - 1) + n;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

/**
 * The month as weeks of seven cells, Monday first; null pads the days that
 * belong to the months either side.
 */
export function monthGrid({ year, month }: Month): (string | null)[][] {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // getUTCDay: Sunday 0. Monday-first offset: Monday 0 … Sunday 6.
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => isoDate(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** What falls on a date, from SGPC's Jantri (`@dh/core`). */
export function observancesOn(date: string): Observance[] {
  return coreObservancesOn(date);
}

/**
 * A month's days from SGPC's Jantri, in date order, for the list under the calendar (the
 * website's "Important days"). A span that starts in the month before still shows.
 */
export function observancesInMonth({ year, month }: Month): Observance[] {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return observancesBetween(isoDate(year, month, 1), isoDate(year, month, last));
}

/** A day in the month's list. `day` is missing when neither the site nor the phone has said. */
export interface MonthRow {
  date: string;
  day: DaySummary | undefined;
  label: DayName | null;
}

/**
 * Every day of the month up to today, newest first: its line from the site's list, or, while
 * that isn't here (offline), from the day itself if it was loaded since the app started.
 */
export function monthRows(
  month: Month,
  today: string,
  list: readonly DaySummary[],
  held: Readonly<Record<string, Day>>,
): MonthRow[] {
  const listed = new Map(list.map((day) => [day.date, day]));
  return monthDates(isoMonth(month), today).map((date) => ({
    date,
    day: listed.get(date) ?? (held[date] && daySummary(held[date])),
    label: dayLabel(date),
  }));
}

const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function monthTitle({ year, month }: Month): string {
  return `${MONTHS_LONG[month - 1]} ${year}`;
}
