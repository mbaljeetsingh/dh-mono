/**
 * The Sikh calendar as Sri Darbar Sahib keeps it: SGPC's yearly Jantri, copied by hand into
 * `jantri/<samvat>.json` (its PDF has no text to read). SGPC's dates, not the original 2003
 * Nanakshahi calendar's, which differ for Sangrand and most Gurpurabs.
 *
 * Each file holds the Jantri as printed: every month's first day (its Sangrand) and entries
 * by Nanakshahi day. English dates are worked out here, and the test checks them against
 * the English dates the Jantri prints beside Masya and Puranmashi.
 *
 * A new Jantri comes out each March (sgpc.net); add it as the next file and to `JANTRIS`.
 */
import j557 from "../jantri/557.json" with { type: "json" };
import j558 from "../jantri/558.json" with { type: "json" };

export const OBSERVANCE_KINDS = [
  "sangrand",
  "masya",
  "puranmashi",
  "gurpurab",
  "historical",
  "bhagat",
] as const;
export type ObservanceKind = (typeof OBSERVANCE_KINDS)[number];

export interface JantriDay {
  day: number;
  until?: number;
  kind: string;
  pa: string;
  en: string;
}

export interface JantriMonth {
  pa: string;
  en: string;
  /** The month's first day, its Sangrand (YYYY-MM-DD). */
  start: string;
  masya: { day: number; date: string }[];
  puranmashi: { day: number; date: string }[];
  days: JantriDay[];
}

export interface Jantri {
  samvat: number;
  source: string;
  months: JantriMonth[];
}

export const JANTRIS: readonly Jantri[] = [j557, j558];

export interface Observance {
  /** YYYY-MM-DD. */
  date: string;
  /** The last day, for a Jor Mela of several days. */
  until?: string;
  kind: ObservanceKind;
  pa: string;
  en: string;
  /** The Nanakshahi month and day, as the Jantri prints them: "੨ ਮਾਘ". */
  nanakshahi: string;
  samvat: number;
}

/** `start` plus `day - 1` days. Dates are plain calendar dates, so done in UTC. */
export function nanakshahiToDate(start: string, day: number): string {
  const t = Date.parse(`${start}T00:00:00Z`) + (day - 1) * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

const GURMUKHI_DIGITS = "੦੧੨੩੪੫੬੭੮੯";
const gurmukhiNumber = (n: number) => String(n).replace(/\d/g, (d) => GURMUKHI_DIGITS[Number(d)]!);

function monthObservances(m: JantriMonth, samvat: number): Observance[] {
  const at = (day: number) => ({
    date: nanakshahiToDate(m.start, day),
    nanakshahi: `${gurmukhiNumber(day)} ${m.pa}`,
    samvat,
  });
  return [
    { ...at(1), kind: "sangrand" as const, pa: `ਸੰਗਰਾਂਦ ${m.pa}`, en: `${m.en} Sangrand` },
    ...m.masya.map((x) => ({ ...at(x.day), kind: "masya" as const, pa: "ਮੱਸਿਆ", en: "Masya" })),
    ...m.puranmashi.map((x) => ({
      ...at(x.day),
      kind: "puranmashi" as const,
      pa: "ਪੂਰਨਮਾਸੀ",
      en: "Puranmashi",
    })),
    ...m.days.map((d) => ({
      ...at(d.day),
      ...(d.until ? { until: nanakshahiToDate(m.start, d.until) } : {}),
      kind: d.kind as ObservanceKind,
      pa: d.pa,
      en: d.en,
    })),
  ];
}

const KIND_ORDER = new Map(OBSERVANCE_KINDS.map((k, i) => [k, i]));

/** Every observance of every Jantri held, by date, then Sangrand first, Gurpurabs before the rest. */
// `sort` on a fresh array, not `toSorted`: the app's Hermes doesn't have it.
export const OBSERVANCES: readonly Observance[] = JANTRIS.flatMap((j) =>
  j.months.flatMap((m) => monthObservances(m, j.samvat)),
).sort((a, b) => a.date.localeCompare(b.date) || KIND_ORDER.get(a.kind)! - KIND_ORDER.get(b.kind)!);

/** The dates the Jantris held cover: first Sangrand to the day before the next year's. */
export function jantriRange(): { first: string; last: string } {
  const months = JANTRIS.flatMap((j) => j.months);
  const lastMonth = months.at(-1)!;
  // A month is at most 32 days; the next Jantri isn't held, so its end is estimated.
  return { first: months[0]!.start, last: nanakshahiToDate(lastMonth.start, 30) };
}

/** Observances that fall on a date, a multi-day Jor Mela included on each of its days. */
export function observancesOn(date: string): Observance[] {
  return OBSERVANCES.filter(
    (o) => o.date === date || (o.until && o.date <= date && date <= o.until),
  );
}

/** Observances from `from` to `to`, inclusive (YYYY-MM-DD). */
export function observancesBetween(from: string, to: string): Observance[] {
  return OBSERVANCES.filter((o) => (o.until ?? o.date) >= from && o.date <= to);
}
