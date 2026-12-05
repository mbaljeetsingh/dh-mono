/**
 * Moving around a recording by its line timings and Katha chapters: which line is lit,
 * where "previous" and "next" go, the ticks on a seek bar. One rule for the website and
 * the app.
 *
 * Timings repeat verses (the reader goes back over the Rahao and reads the closing lines
 * twice), so every step here is by time: the next line is the next timed stretch after
 * now, never `verse + 1`.
 */
import type { Chapter, LineTiming } from "./day.ts";
import { verseAt } from "./read-along.ts";

/** 65 → "1:05", 3723 → "1:02:03"; anything that isn't a time yet → "0:00". */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/**
 * The verse to light at `t`. Unlike `verseAt`, a pause between two timed stretches keeps the
 * line just read rather than going blank, so the lit line doesn't flicker off between
 * lines. Null before the first line starts (the opening announcement).
 */
export function heldVerseAt(lines: readonly LineTiming[], t: number): number | null {
  const exact = verseAt(lines, t);
  if (exact !== null) return exact;
  return lines[timingIndexAt(lines, t)]?.verse ?? null;
}

/** Index of the stretch (or chapter) playing at `t`, or the last one started; -1 before the first. */
export function timingIndexAt(entries: readonly { start: number }[], t: number): number {
  let lo = 0;
  let hi = entries.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (entries[mid]!.start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Sorted, de-duplicated start times: the ticks on a seek bar and the stops for skipping. */
export function stops(points: readonly { start: number }[]): number[] {
  // Not toSorted: Hermes (the app) doesn't have it.
  return [...new Set(points.map((p) => p.start))].sort((a, b) => a - b);
}

/**
 * Where "previous" and "next" stop in a recording: its lines (recitation), else its
 * chapters (Katha). Empty when it has neither, and the buttons move by 15 seconds instead.
 */
export function skipStops(audio: {
  lines?: readonly LineTiming[];
  chapters?: readonly Chapter[];
}): number[] {
  if (audio.lines?.length) return stops(audio.lines);
  if (audio.chapters?.length) return stops(audio.chapters);
  return [];
}

/** How far "previous" and "next" move in a recording with no lines or chapters to stop at. */
export const NUDGE_SECONDS = 15;

/**
 * How far past a stop "now" may sit and still count as on it. A seek can land a little
 * early (an MP3 seeks to a frame): without this, "next" from just before a line's start
 * would land on that same start, again and again.
 */
const SLACK = 0.25;

/**
 * Where a skip lands. Forward is the next stop after `t`. Back is the start of the current
 * stretch, unless that was under `grace` seconds ago, in which case the one before it:
 * the same rule as a music player's previous button, so a double press goes back a line.
 * Back from the first line, or before it, is the very start (the opening announcement).
 * Null forward after the last stop.
 */
export function skipTarget(
  starts: readonly number[],
  t: number,
  direction: 1 | -1,
  grace = 2,
): number | null {
  if (direction === 1) return starts.find((s) => s > t + SLACK) ?? null;
  const before = starts.filter((s) => s <= t + SLACK);
  const current = before.at(-1);
  if (current === undefined) return 0;
  if (t - current >= grace) return current;
  return before.at(-2) ?? 0;
}

/**
 * Where "previous" or "next" goes from `t`, whatever the recording: by line or chapter
 * where there are stops (`skipStops`), else, and after the last one (a Katha's last
 * chapter can start many minutes before its end), `NUDGE_SECONDS` either way.
 */
export function skipPosition(starts: readonly number[], t: number, direction: 1 | -1): number {
  const to = starts.length ? skipTarget(starts, t, direction) : null;
  return to ?? Math.max(0, t + direction * NUDGE_SECONDS);
}

/** The chapter running at `t`: the last one started. */
export function chapterAt<C extends { start: number }>(
  chapters: readonly C[],
  t: number,
): C | null {
  return chapters[timingIndexAt(chapters, t)] ?? null;
}

/**
 * Every time a verse is read. Back-to-back stretches of the same verse count once: they
 * are one reading split by the aligner.
 */
export function readingsOf(lines: readonly LineTiming[], verse: number): number[] {
  const out: number[] = [];
  lines.forEach((l, i) => {
    if (l.verse !== verse) return;
    if (i > 0 && lines[i - 1]!.verse === verse) return;
    out.push(l.start);
  });
  return out;
}

/** Every point in the Katha where the Giani takes up this verse. */
export function explanationsOf(chapters: readonly Chapter[], verse: number): number[] {
  return chapters.filter((c) => c.verse === verse).map((c) => c.start);
}
