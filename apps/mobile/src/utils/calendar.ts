/**
 * The Calendar tab's month view (blueprint screen 11): weeks Monday first, as
 * the mockup draws them, and the days of the Sikh calendar marked on it.
 *
 * Dates are YYYY-MM-DD strings throughout and built from their parts, never
 * through the phone's time zone (see format-date.ts).
 */

export type ObservanceKind = "sangrand" | "gurpurab" | "masya" | "puranmashi";

export interface Observance {
  date: string;
  /** Inclusive, for stretches such as the Shaheedi week. */
  until?: string;
  kind: ObservanceKind;
  name: string;
}

/**
 * SAMPLE DATA, hand-written for Dec 2026 – Jan 2027 so the month view has
 * something to mark. Dates are approximate: the real ones come each year from
 * the SGPC Jantri (Nanakshahi and lunar), which nothing reads yet.
 */
export const SAMPLE_OBSERVANCES: readonly Observance[] = [
  { date: "2026-12-09", kind: "masya", name: "Masya" },
  { date: "2026-12-16", kind: "sangrand", name: "Poh Sangrand" },
  {
    date: "2026-12-21",
    until: "2026-12-27",
    kind: "gurpurab",
    name: "Shaheedi of the Sahibzade",
  },
  { date: "2026-12-24", kind: "puranmashi", name: "Puranmashi" },
  { date: "2027-01-07", kind: "masya", name: "Masya" },
  { date: "2027-01-14", kind: "sangrand", name: "Magh Sangrand" },
  {
    date: "2027-01-15",
    kind: "gurpurab",
    name: "Gurpurab of Sri Guru Gobind Singh Ji",
  },
  { date: "2027-01-22", kind: "puranmashi", name: "Puranmashi" },
];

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

/** What falls on a date: a single day, or inside a stretch. */
export function observancesOn(
  date: string,
  list: readonly Observance[] = SAMPLE_OBSERVANCES,
): Observance[] {
  return list.filter((o) => date === o.date || (o.until && date > o.date && date <= o.until));
}

/** Observances starting on or after `from`, soonest first, for "Coming up". */
export function comingUp(
  from: string,
  count: number,
  list: readonly Observance[] = SAMPLE_OBSERVANCES,
): Observance[] {
  // Not toSorted: Hermes doesn't have it.
  return list
    .filter((o) => (o.until ?? o.date) >= from)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, count);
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
