/** The words posted with the day's image on Instagram and Facebook. */
import { type Day, isHeading, PADA_END, rahaoVerses, type Verse } from "@dh/core";
import { english, sourceName } from "@dh/share-card";

export type Service = "instagram" | "facebook";

/**
 * The caption's first line. It names the day, so it is also how post-social.ts recognises
 * a post that already went out.
 */
export function captionTitle(day: Day): string {
  const date = new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return `ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ, ਸ੍ਰੀ ਦਰਬਾਰ ਸਾਹਿਬ · ${date} · Ang ${day.shabad.ang}`;
}

/**
 * The Rahao, or the first pada of a Salok or Pauri, which has none. Whole, because one line's
 * translation often stops mid-sentence.
 */
function featured({ verses }: Day): Verse[] {
  const rahao = Math.min(...rahaoVerses(verses));
  const start = Number.isFinite(rahao) ? rahao : verses.findIndex((v) => !isHeading(v.gurmukhi));
  const end = verses.findIndex(
    (v, i) => i >= start && (v.gurmukhi.includes("ਰਹਾਉ") || PADA_END.test(v.gurmukhi)),
  );
  return verses.slice(start, end < 0 ? undefined : end + 1);
}

export function caption(day: Day, service: Service): string {
  const verses = featured(day);
  // BaniDB's English ends a pada with its number and "Pause": ||1||Pause||
  const en = english(verses);
  const meaning = en?.text.replace(/\s*\|\|(\s*(\d+|Pause)\s*\|\|)+/g, "");
  // Links in Instagram captions can't be tapped.
  const where = service === "instagram" ? "link in bio" : `https://hukamnama.app/${day.date}`;
  return [
    captionTitle(day),
    "",
    ...verses.map((v) => v.gurmukhi),
    ...(en ? [`${meaning} (${sourceName(en.source, "en")})`] : []),
    "",
    `Read along with the recitation and Katha: ${where}`,
    "#hukamnama #darbarsahib #gurbani #waheguru",
  ].join("\n");
}
