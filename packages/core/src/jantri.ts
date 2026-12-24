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

const MONTHS = JANTRIS.flatMap((j) => j.months.map((m) => ({ ...m, samvat: j.samvat })));

/**
 * The day after the last Jantri held. A month ends where the next one starts, but the last
 * one has no next: a Nanakshahi year begins on the same date each year (1 Chet, 14 March).
 */
const JANTRIS_END = JANTRIS.at(-1)!.months[0]!.start.replace(/^\d+/, (y) => String(Number(y) + 1));

/** A Nanakshahi date or month in both scripts; `en` is what a screen reader says. */
export interface Nanakshahi {
  pa: string;
  en: string;
}

/** 23 Dec 2026 → "੮ ਪੋਹ ੫੫੮" and "8 Poh 558", or null outside the Jantris held. */
export function nanakshahiDate(date: string): Nanakshahi | null {
  const m = date < JANTRIS_END ? MONTHS.filter((x) => x.start <= date).at(-1) : undefined;
  if (!m) return null;
  const day = Math.round((Date.parse(date) - Date.parse(m.start)) / 86_400_000) + 1;
  return {
    pa: `${gurmukhiNumber(day)} ${m.pa} ${gurmukhiNumber(m.samvat)}`,
    en: `${day} ${m.en} ${m.samvat}`,
  };
}

/** The Nanakshahi months from `from` to `to`: December 2026 is "ਮੱਘਰ – ਪੋਹ ੫੫੮". */
export function nanakshahiMonths(from: string, to: string): Nanakshahi | null {
  const held = MONTHS.filter(
    (m, i) => m.start <= to && (MONTHS[i + 1]?.start ?? JANTRIS_END) > from,
  );
  if (held.length === 0) return null;
  // The year once, unless a new one begins in between ("ਫੱਗਣ ੫੫੭ – ਚੇਤ ੫੫੮").
  const text = (name: "pa" | "en", year: (samvat: number) => string) =>
    held
      .map((m, i) => (m.samvat === held[i + 1]?.samvat ? m[name] : `${m[name]} ${year(m.samvat)}`))
      .join(" – ");
  return { pa: text("pa", gurmukhiNumber), en: text("en", String) };
}

const isMoon = ({ kind }: Observance) => kind === "masya" || kind === "puranmashi";

/** Masya or Puranmashi, if the day is one: said beside its date, never as its name. */
export function moonOn(date: string): string | null {
  return observancesOn(date).find(isMoon)?.en ?? null;
}

/** What names a day, first to last: a Gurpurab or Sangrand before a historical day or a Bhagat's. */
const NAMES: readonly ObservanceKind[] = ["gurpurab", "sangrand", "historical", "bhagat"];

export interface DayName {
  kind: ObservanceKind;
  /** "Parivar Vichhora at Sarsa Nangal and 1 more". */
  text: string;
}

/** The one name to call a day by, or null for an ordinary day and outside the Jantris held. */
export function dayName(date: string): DayName | null {
  const names = observancesOn(date)
    .filter((o) => NAMES.includes(o.kind))
    .sort((a, b) => NAMES.indexOf(a.kind) - NAMES.indexOf(b.kind));
  const first = names[0];
  if (!first) return null;
  const more = names.length - 1;
  return { kind: first.kind, text: more ? `${first.en} and ${more} more` : first.en };
}

/** What a list writes beside a day: its name, or its moon when it has none. */
export function dayLabel(date: string): DayName | null {
  const moon = observancesOn(date).find(isMoon);
  return dayName(date) ?? (moon ? { kind: moon.kind, text: moon.en } : null);
}
