/**
 * hukamnama.app links opened in the app (universal links on iOS, app links on Android):
 * `/` is Today and `/YYYY-MM-DD` a day, as on the web, with the web's `?line=`, `?t=` and
 * `audio=katha` (read by @dh/core's `parseDaySearch`, so both read a link alike).
 *
 * Strings are split by hand: React Native's URL has thrown "not implemented" for
 * `searchParams`, which a test under Node would never show.
 */
import { parseDaySearch, type DaySearch } from "@dh/core";

const SITE = /^https?:\/\/(?:www\.)?hukamnama\.app(?=[/?#]|$)([^?#]*)(?:\?([^#]*))?/i;
const DATE_PATH = /^\/(\d{4}-\d{2}-\d{2})\/?$/;

/**
 * The app route for a URL the system hands us: a site link becomes Today or `/day/<date>`
 * with its valid parameters; anything else (`hukamnama://`, a dev client's URL) is
 * returned as it came, for Expo Router to read.
 */
export function appPathFor(url: string): string {
  const site = SITE.exec(url);
  if (!site) return url;
  const date = DATE_PATH.exec(site[1] ?? "")?.[1];
  // Any other page of the site (/privacy/, say) has no screen here: Today is the closest.
  return `${date ? `/day/${date}` : "/"}${searchString(parseDaySearch(queryOf(site[2] ?? "")))}`;
}

/** A route's search params (Expo Router gives a repeated one as an array) as a DaySearch. */
export function searchFromParams(params: Record<string, string | string[] | undefined>): DaySearch {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return parseDaySearch({
    line: first(params.line),
    t: first(params.t),
    audio: first(params.audio),
  });
}

/** One link's identity, so a screen that stays mounted acts on each link once. */
export function linkKey(date: string, search: DaySearch): string | null {
  const s = searchString(search);
  return s ? `${date}${s}` : null;
}

function queryOf(query: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of query.split("&")) {
    const eq = pair.indexOf("=");
    const key = eq < 0 ? pair : pair.slice(0, eq);
    if (!key) continue;
    try {
      out[decodeURIComponent(key)] = decodeURIComponent(
        (eq < 0 ? "" : pair.slice(eq + 1)).replace(/\+/g, " "),
      );
    } catch {
      // A malformed escape: drop that parameter, as the web drops what makes no sense.
    }
  }
  return out;
}

function searchString(search: DaySearch): string {
  const parts: string[] = [];
  if (search.line !== undefined) parts.push(`line=${search.line}`);
  if (search.t !== undefined) parts.push(`t=${search.t}`);
  if (search.audio) parts.push(`audio=${search.audio}`);
  return parts.length ? `?${parts.join("&")}` : "";
}
