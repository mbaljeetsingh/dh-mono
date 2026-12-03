/** How a shabad's verses are set on the Ang page. */
import type { Day, Verse } from "@dh/core";

/** Ends with a verse number such as ॥੧॥ or ॥੪॥੭॥੫੭॥: the close of a pada. */
const PADA_END = /॥[੦-੯]+॥\s*$/;

/**
 * Indexes of the Rahao verses: the verse marked ਰਹਾਉ and the lines of its pada before it
 * (back to the previous numbered close), all set heavier, as in the Saroop.
 */
export function rahaoVerses(verses: readonly Pick<Verse, "gurmukhi">[]): Set<number> {
  const out = new Set<number>();
  verses.forEach((v, i) => {
    if (!v.gurmukhi.includes("ਰਹਾਉ")) return;
    out.add(i);
    for (let j = i - 1; j >= 0; j--) {
      const prev = verses[j]!.gurmukhi;
      if (PADA_END.test(prev) || isHeading(prev)) break;
      out.add(j);
    }
  });
  return out;
}

/** The opening line that names the Raag and Mahalla, e.g. ਸੋਰਠਿ ਮਹਲਾ ੫ ॥ */
export function isHeading(gurmukhi: string): boolean {
  return /ਮਹਲਾ|ਮਃ/.test(gurmukhi) && !PADA_END.test(gurmukhi) && gurmukhi.split(" ").length <= 5;
}

/** "Wed 2 Dec", "2 Dec", or with the year, "2 Dec 2025". Formatted in UTC as a plain date. */
export function shortDate(date: string, weekday = false, year = false): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: weekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

/** "Tuesday, 1 December 2026". The date is Amritsar's, so it is formatted in UTC as a plain date. */
export function longDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function pageTitle(day: Day): string {
  return `Hukamnama, ${longDate(day.date)} · Ang ${day.shabad.ang} · Sri Darbar Sahib`;
}

export function pageDescription(day: Day): string {
  const first = day.verses.find((v) => !isHeading(v.gurmukhi)) ?? day.verses[0]!;
  const en = first.translations.en?.text;
  return (
    `The Hukamnama from ${day.place.name}, ${longDate(day.date)}: ` +
    `Ang ${day.shabad.ang}, ${day.shabad.raag.english}, ${day.shabad.writer.english}. ` +
    `${first.gurmukhi}${en ? ` (${en})` : ""}`
  );
}
