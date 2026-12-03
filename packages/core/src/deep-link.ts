/**
 * Links into a day: `?line=6` (the sixth line, counted from 1 as the page shows it) and
 * `?t=124` (124 seconds into the recitation; add `audio=katha` for the Katha). The web
 * page and the app (opening a hukamnama.app link) read them by the same rules.
 */
import type { Day } from "./day.ts";
import { firstStartOf } from "./read-along.ts";

export type DaySearch = { line?: number; t?: number; audio?: "katha" };

/** Keep what makes sense, drop the rest silently (a link is typed or pasted by hand). */
export function parseDaySearch(raw: Record<string, unknown>): DaySearch {
  const out: DaySearch = {};
  const line = Number(raw.line);
  if (Number.isInteger(line) && line >= 1) out.line = line;
  const t = Number(raw.t);
  if (Number.isFinite(t) && t >= 0) out.t = Math.round(t * 10) / 10;
  if (raw.audio === "katha") out.audio = "katha";
  return out;
}

export type Cue = {
  kind: "recitation" | "katha";
  /** Seconds into the file, or null when the link only points at a line. */
  at: number | null;
  /** Index into `day.verses`, when the link names a line. */
  verse: number | null;
};

/** What a link asks for on this day, or null if nothing (or nothing that exists). */
export function cueFor(day: Day, search: DaySearch): Cue | null {
  const kind = search.audio ?? "recitation";
  const verse =
    search.line !== undefined && search.line <= day.verses.length ? search.line - 1 : null;
  let at = search.t ?? null;
  if (at === null && verse !== null) {
    const lines = day.audio.recitation?.lines;
    at = lines ? firstStartOf(lines, verse) : null;
  }
  if (at === null && verse === null) return null;
  return { kind: at !== null ? kind : "recitation", at, verse };
}
