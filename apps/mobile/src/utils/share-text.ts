/**
 * What goes to the system share sheet: the Gurbani, its English, where it is
 * from, and a link to the day on the web.
 *
 * Text first, because it is what WhatsApp shows in a chat and what survives
 * being forwarded; the Status image is a separate option (hooks/use-share.ts).
 */
import type { Day } from "@dh/core";

import { longDate } from "./format-date.ts";
import { featuredVerse } from "./verse-roles.ts";

/**
 * Where the web app answers `/YYYY-MM-DD`. Not decided yet: the blueprint's
 * mockups say hukam.app. One constant, so choosing the domain is one edit.
 */
export const SITE_ORIGIN = "https://hukam.app";

export function dayUrl(date: string, params: { line?: number; t?: number } = {}): string {
  const query = new URLSearchParams();
  if (params.line !== undefined) query.set("line", String(params.line));
  if (params.t !== undefined) query.set("t", String(Math.floor(params.t)));
  const qs = query.toString();
  return `${SITE_ORIGIN}/${date}${qs ? `?${qs}` : ""}`;
}

function source(day: Day): string {
  const { ang, raag, writer } = day.shabad;
  return `Ang ${ang} · ${raag.english} · ${writer.english}`;
}

/**
 * The whole Hukamnama, as one message. A Vaak has no date page to link to,
 * so it goes without the link and the date.
 */
export function dayShareText(day: Day, { vaak = false } = {}): string {
  const verse = day.verses[featuredVerse(day.verses)]!;
  const lines = [
    vaak ? "ਵਾਕ · Vaak from Sri Guru Granth Sahib Ji" : `ਹੁਕਮਨਾਮਾ · ${day.place.name}`,
    vaak ? undefined : longDate(day.date),
    "",
    verse.gurmukhi,
    verse.translations.en?.text,
    "",
    source(day),
    vaak ? undefined : dayUrl(day.date),
  ];
  return lines.filter((l) => l !== undefined).join("\n");
}

/** One line, linking to the day with that line picked out. */
export function lineShareText(day: Day, verse: number, { vaak = false } = {}): string {
  const v = day.verses[verse];
  if (!v) return dayShareText(day, { vaak });
  const lines = [
    v.gurmukhi,
    v.translations.en?.text,
    "",
    vaak ? source(day) : `Hukamnama · ${longDate(day.date)} · ${source(day)}`,
    vaak ? undefined : dayUrl(day.date, { line: verse }),
  ];
  return lines.filter((l) => l !== undefined).join("\n");
}
