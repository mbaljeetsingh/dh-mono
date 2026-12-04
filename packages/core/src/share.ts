/** What sharing sends, the same from the website and the app: the Gurbani, then the link. */
import type { Day } from "./day.ts";
import type { DaySearch } from "./deep-link.ts";
import { featuredVerses } from "./rahao.ts";

export const SITE = "https://hukamnama.app";

export type ShareContent = { title: string; text: string; url: string };

/** The link to a day, or to a line or moment of it. */
export function dayUrl(date: string, search: DaySearch = {}): string {
  // By hand: React Native's URLSearchParams is incomplete.
  const query = [
    search.line !== undefined && `line=${search.line}`,
    search.t !== undefined && `t=${Math.floor(search.t)}`,
    search.audio && `audio=${search.audio}`,
  ].filter(Boolean);
  return `${SITE}/${date}${query.length ? `?${query.join("&")}` : ""}`;
}

/** The day by its Rahao, or one line of it with its English. */
export function shareContent(day: Day, search: DaySearch = {}, verse?: number): ShareContent {
  // "Tue, 1 Dec 2026". Not toLocaleDateString, which differs between phones and browsers.
  const date = new Date(`${day.date}T00:00:00Z`).toUTCString().slice(0, 16).replace(" 0", " ");
  const title = `Hukamnama, ${date} · Ang ${day.shabad.ang}`;
  const line = verse === undefined ? undefined : day.verses[verse];
  const gurbani = line
    ? [line.gurmukhi, ...(line.translations.en ? [line.translations.en.text] : [])]
    : featuredVerses(day.verses).map((v) => v.gurmukhi);
  return { title, text: [title, "", ...gurbani].join("\n"), url: dayUrl(day.date, search) };
}
