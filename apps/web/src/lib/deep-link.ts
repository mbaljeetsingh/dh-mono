/**
 * Links into a day's page: `?line=6` (the sixth line, counted from 1 as the page shows it)
 * and `?t=124` (124 seconds into the recitation; add `audio=katha` for the Katha). Both
 * cue the audio rather than play it, because browsers block sound nobody asked for.
 */
import { type Day, firstStartOf } from "@dh/core";

export type DaySearch = { line?: number; t?: number; audio?: "katha" };

/** TanStack Router's `validateSearch`: keep what makes sense, drop the rest silently. */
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

/** The search string for a link to this moment or line, e.g. "?t=124". */
export function searchString(search: DaySearch): string {
  const p = new URLSearchParams();
  if (search.line !== undefined) p.set("line", String(search.line));
  if (search.t !== undefined) p.set("t", String(Math.floor(search.t)));
  if (search.audio) p.set("audio", search.audio);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** The full link to a day's page, for sharing. The origin is wherever this page is served. */
export function dayUrl(date: string, search: DaySearch = {}): string {
  const origin = typeof location === "undefined" ? "" : location.origin;
  return `${origin}/${date}${searchString(search)}`;
}
