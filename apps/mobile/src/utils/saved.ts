/**
 * What a person has kept: whole Hukamnamas and single lines, each with an
 * optional short note (blueprint screen 15). Stored on this phone only.
 *
 * Each item carries a snapshot of its text, so the Saved tab can show it
 * without loading anything, and so a line saved from a random shabad (which has no
 * date to load again) still reads in full.
 */
import type { Day } from "@dh/core";

import { featuredVerse } from "./verse-roles.ts";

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

/** Keyed by shabad as well as date, so a random shabad saved today never collides with today's Hukamnama. */
export const dayKey = (day: Day, fromRandom = false) =>
  `day:${fromRandom ? "random" : day.date}:${day.shabad.id}`;

export const lineKey = (day: Day, verse: number) =>
  `line:${day.shabad.id}:${day.verses[verse]?.id ?? verse}`;

export function parseSaved(raw: string | undefined | null): SavedItem[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is SavedItem =>
        !!x &&
        typeof x === "object" &&
        typeof x.key === "string" &&
        (x.kind === "day" || x.kind === "line") &&
        typeof x.gurmukhi === "string",
    );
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
  if (isSaved(items, key)) return items.filter((i) => i.key !== key);
  const verse = day.verses[featuredVerse(day.verses)]!;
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
  if (isSaved(items, key)) return items.filter((i) => i.key !== key);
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
