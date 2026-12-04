/** How a shabad's verses are set on the Ang page. */
import { type Day, isHeading } from "@dh/core";

export { isHeading, rahaoVerses } from "@dh/core";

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
