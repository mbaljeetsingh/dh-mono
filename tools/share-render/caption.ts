/** The words posted with the day's image on Instagram and Facebook. */
import { type Day, featuredVerses } from "@dh/core";
import { explanation, sourceName } from "@dh/share-card";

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

export function caption(day: Day, service: Service): string {
  const verses = featuredVerses(day.verses);
  const en = explanation(verses, "en");
  // Links in Instagram captions can't be tapped.
  const where = service === "instagram" ? "link in bio" : `https://hukamnama.app/${day.date}`;
  return [
    captionTitle(day),
    "",
    ...verses.map((v) => v.gurmukhi),
    ...(en ? [`${en.text} (${sourceName(en.source, "en")})`] : []),
    "",
    `Read along with the recitation and Katha: ${where}`,
    "#hukamnama #darbarsahib #gurbani #waheguru",
  ].join("\n");
}
