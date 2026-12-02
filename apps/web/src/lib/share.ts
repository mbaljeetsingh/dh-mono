/** What gets shared or copied: plain text a person would send on WhatsApp, with the link last. */
import type { Day, Verse } from "@dh/core";

import { isHeading, longDate } from "@/lib/shabad";
import { sourceName } from "@/lib/sources";

export type ShareContent = { title: string; text: string; url: string };

/** Which translations the reader has on, so a copy holds what they were reading. */
export type ShownTranslations = { english: boolean; punjabi: boolean };

function header(day: Day): string {
  return `Hukamnama, ${longDate(day.date)} · ${day.place.name} · Ang ${day.shabad.ang}`;
}

function translations(verse: Verse, shown: ShownTranslations): string[] {
  const out: string[] = [];
  const { en, pa } = verse.translations;
  if (shown.english && en) out.push(`${en.text} (${sourceName(en.source)})`);
  if (shown.punjabi && pa) out.push(`${pa.text} (${sourceName(pa.source)})`);
  return out;
}

/** The whole shabad, for "Copy text" on the page. */
export function shabadText(day: Day, shown: ShownTranslations): string {
  const body = day.verses.map((v) => [v.gurmukhi, ...translations(v, shown)].join("\n"));
  return [header(day), "", body.join("\n\n")].join("\n");
}

/** The page: its opening line as a teaser, the way people forward the Hukamnama. */
export function dayShare(day: Day, url: string): ShareContent {
  const first = day.verses.find((v) => !isHeading(v.gurmukhi)) ?? day.verses[0]!;
  return {
    title: `Hukamnama, ${longDate(day.date)}`,
    text: `${header(day)}\n\n${first.gurmukhi}`,
    url,
  };
}

/** One line, with whichever translations the reader has on. */
export function lineShare(
  day: Day,
  verseIndex: number,
  shown: ShownTranslations,
  url: string,
): ShareContent {
  const verse = day.verses[verseIndex]!;
  return {
    title: `Hukamnama, ${longDate(day.date)}, line ${verseIndex + 1}`,
    text: [verse.gurmukhi, ...translations(verse, shown), "", header(day)].join("\n"),
    url,
  };
}

/** Text and link in one string, for the clipboard and WhatsApp. */
export function withLink(content: ShareContent): string {
  return `${content.text}\n\n${content.url}`;
}

export function whatsappUrl(content: ShareContent): string {
  return `https://wa.me/?text=${encodeURIComponent(withLink(content))}`;
}
