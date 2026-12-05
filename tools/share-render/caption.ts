/** The words posted with the day's image on Instagram and Facebook. */
import { type Day, featuredVerses } from "@dh/core";
import { englishDate, explanation } from "@dh/share-card";

export type Service = "instagram" | "facebook";

/**
 * The caption's first line. It names the day, so it is also how post-social.ts recognises
 * a post that already went out.
 */
export function captionTitle(day: Day): string {
  return `ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ, ਸ੍ਰੀ ਦਰਬਾਰ ਸਾਹਿਬ · ${englishDate(day.date)} · Ang ${day.shabad.ang}`;
}

export function caption(day: Day, service: Service): string {
  const verses = featuredVerses(day.verses);
  const en = explanation(verses, "en");
  // Links in Instagram captions can't be tapped, but can be copied: the address short, to
  // read and copy, and the bio's link to tap.
  const where =
    service === "instagram"
      ? `hukamnama.app/${day.date} (link in bio)`
      : `https://hukamnama.app/${day.date}`;
  return [
    captionTitle(day),
    "",
    ...verses.map((v) => v.gurmukhi),
    ...(en ? [en.text] : []),
    "",
    `Read along with the recitation and Katha: ${where}`,
    "#hukamnama #darbarsahib #gurbani #waheguru",
  ].join("\n");
}
