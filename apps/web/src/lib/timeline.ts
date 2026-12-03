/**
 * Moving around a recording by its line timings and Katha chapters.
 *
 * Timings repeat verses (the reader goes back over the Rahao and reads the closing lines
 * twice), so every step here is by time: the next line is the next timed stretch after
 * now, never `verse + 1`.
 */
import { type Chapter, type LineTiming, verseAt } from "@dh/core";

/** 65 → "1:05", 3723 → "1:02:03". */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/**
 * The verse to show at `t`. Unlike `verseAt`, a pause between two timed stretches keeps the
 * line just read rather than going blank, so the lit line doesn't flicker off between
 * lines. Null before the first line starts (the opening announcement).
 */
export function heldVerseAt(lines: readonly LineTiming[], t: number): number | null {
  const exact = verseAt(lines, t);
  if (exact !== null) return exact;
  return lines[timingIndexAt(lines, t)]?.verse ?? null;
}

/** Index into `lines` of the stretch playing at `t`, or the last one started; -1 before the first. */
export function timingIndexAt(lines: readonly LineTiming[], t: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid]!.start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Sorted, de-duplicated start times: the ticks on a seek bar and the stops for skipping. */
export function stops(points: readonly { start: number }[]): number[] {
  return [...new Set(points.map((p) => p.start))].toSorted((a, b) => a - b);
}

/**
 * Where a skip lands. Forward is the next stop after `t`. Back is the start of the current
 * stretch, unless that was under `grace` seconds ago, in which case the one before it:
 * the same rule as a music player's previous button, so a double press goes back a line.
 */
export function skipTarget(
  starts: readonly number[],
  t: number,
  direction: 1 | -1,
  grace = 2,
): number | null {
  if (direction === 1) return starts.find((s) => s > t + 0.05) ?? null;
  const before = starts.filter((s) => s <= t + 0.05);
  const current = before.at(-1);
  if (current === undefined) return 0;
  if (t - current >= grace) return current;
  return before.at(-2) ?? 0;
}

/** The chapter running at `t`: the last one started. */
export function chapterAt(chapters: readonly Chapter[], t: number): Chapter | null {
  let found: Chapter | null = null;
  for (const c of chapters) {
    if (c.start <= t) found = c;
    else break;
  }
  return found;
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
