/**
 * Links into a day's page: `?line=6` and `?t=124` (with `audio=katha` for the Katha), read
 * by @dh/core's rules, which the app shares. Both cue the audio rather than play it, because
 * browsers block sound nobody asked for.
 */
import type { DaySearch } from "@dh/core";

export { cueFor, parseDaySearch, type Cue, type DaySearch } from "@dh/core";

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
