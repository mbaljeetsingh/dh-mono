/**
 * What a person has kept: whole Hukamnamas and single lines, each with an
 * optional short note (blueprint screen 15). Stored on this phone only.
 *
 * Each item carries a snapshot of its text, so the Saved tab can show it
 * without loading anything, and so a line saved from a random shabad (which has no
 * date to load again) still reads in full.
 */
import { leadVerse, type Day } from "@dh/core";

export const SAVED_KEY = "dh:saved";

/** Long enough for "for Papa ji" or a date; short enough to sit under a line. */
export const NOTE_MAX = 140;

interface Base {
  /** Stable identity: see `dayKey` and `lineKey`. */
  key: string;
  /** The Day's date; absent for a random shabad, which isn't a dated Hukamnama. */
  date?: string;
  ang: number;
  raag: string;
  gurmukhi: string;
  english?: string;
  savedAt: string;
  note?: string;
}

export type SavedItem = (Base & { kind: "day" }) | (Base & { kind: "line"; verse: number });

/**
 * A day by its date alone: its text can be corrected, and its first shabad with it (41 days in
 * December 2026). A random shabad has no date of its own, so it goes by its shabad.
 */
export const dayKey = (day: Day, fromRandom = false) =>
  fromRandom ? `day:random:${day.shabad.id}` : `day:${day.date}`;

/** By BaniDB's verse id, for the same reason. */
export const lineKey = (day: Day, verse: number) => `line:${day.verses[verse]?.id ?? verse}`;

/**
 * Where a saved line is in its day now: by its verse id, since lines before it may have been
 * added when the day's text was corrected. Its old place if the day has no such verse.
 */
export function lineIndex(day: Day, key: string | undefined, index: number): number {
  const found = key ? day.verses.findIndex((_, i) => lineKey(day, i) === key) : -1;
  return found < 0 ? index : found;
}

/** Items saved before 30 Dec 2026 have the day's first shabad in their keys. */
const withoutShabad = (key: string) =>
  key.replace(/^(day:\d{4}-\d{2}-\d{2}):\d+$/, "$1").replace(/^line:\d+:(\d+)$/, "line:$1");

/** Without the item, or any other kept under an older key for the same thing (`rekeyed`). */
const without = (items: SavedItem[], key: string) =>
  items.filter((i) => withoutShabad(i.key) !== key);

/** Items under today's keys. One whose key is already taken keeps its old one, so none is lost. */
function rekeyed(items: SavedItem[]): SavedItem[] {
  const taken = new Set(items.map((i) => i.key));
  return items.map((i) => {
    const key = withoutShabad(i.key);
    if (key === i.key || taken.has(key)) return i;
    taken.add(key);
    return { ...i, key };
  });
}

export function parseSaved(raw: string | undefined | null): SavedItem[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const items = parsed.filter(
      (x): x is SavedItem =>
        !!x &&
        typeof x === "object" &&
        typeof x.key === "string" &&
        (x.kind === "day" || x.kind === "line") &&
        typeof x.gurmukhi === "string",
    );
    return rekeyed(items);
  } catch {
    return [];
  }
}

export function isSaved(items: readonly SavedItem[], key: string): boolean {
  return items.some((i) => i.key === key);
}

/** Save the whole Hukamnama, or unsave it if it was kept. Newest first. */
export function toggleDay(
  items: SavedItem[],
  day: Day,
  now: Date,
  fromRandom = false,
): SavedItem[] {
  const key = dayKey(day, fromRandom);
  if (isSaved(items, key)) return without(items, key);
  const verse = day.verses[leadVerse(day.verses)]!;
  return [
    {
      kind: "day",
      key,
      date: fromRandom ? undefined : day.date,
      ang: day.shabad.ang,
      raag: day.shabad.raag.english,
      gurmukhi: verse.gurmukhi,
      english: verse.translations.en?.text,
      savedAt: now.toISOString(),
    },
    ...items,
  ];
}

/** Save one line, or unsave it. */
export function toggleLine(
  items: SavedItem[],
  day: Day,
  verse: number,
  now: Date,
  fromRandom = false,
): SavedItem[] {
  const key = lineKey(day, verse);
  if (isSaved(items, key)) return without(items, key);
  const v = day.verses[verse];
  if (!v) return items;
  return [
    {
      kind: "line",
      key,
      verse,
      date: fromRandom ? undefined : day.date,
      ang: day.shabad.ang,
      raag: day.shabad.raag.english,
      gurmukhi: v.gurmukhi,
      english: v.translations.en?.text,
      savedAt: now.toISOString(),
    },
    ...items,
  ];
}

/** Set or clear (empty string) an item's note, trimmed and capped. */
export function setNote(items: SavedItem[], key: string, note: string): SavedItem[] {
  const text = note.trim().slice(0, NOTE_MAX);
  return items.map((i) => {
    if (i.key !== key) return i;
    const { note: _old, ...rest } = i;
    return text ? { ...rest, note: text } : rest;
  });
}
