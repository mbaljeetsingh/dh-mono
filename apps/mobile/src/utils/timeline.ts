/**
 * Moving around a recording by its timings: skip a line, which chapter of the
 * Katha is playing, where the seek bar's ticks go.
 *
 * Timings repeat verses (the reader goes back over lines and reads the closing
 * lines twice), so every move here is by time through the timing entries,
 * never by verse index: "next line" after the second reading of verse 4 is
 * verse 5, not the first reading of verse 5's neighbour.
 *
 * Candidates for @dh/core once the web player needs the same moves.
 */
import { timingsMatch, type Audio, type Chapter, type LineTiming } from "@dh/core";

/** A tap on "previous" this soon into a line goes to the line before, as music players do. */
const RESTART_GRACE_SEC = 2;

/** A small lead so "next" from exactly a line's start doesn't land on that same start. */
const EPSILON = 0.25;

/** Index of the last entry starting at or before `t`, or -1 before the first. */
export function entryIndexAt(entries: readonly { start: number }[], t: number): number {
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

/** Where the next line starts after `t`, or null after the last one. */
export function nextLineStart(lines: readonly LineTiming[], t: number): number | null {
  return lines.find((l) => l.start > t + EPSILON)?.start ?? null;
}

/**
 * Where "previous" goes from `t`: the start of the current line if it has been
 * playing a while, else the line before it. Before the first line, null.
 */
export function previousLineStart(lines: readonly LineTiming[], t: number): number | null {
  const i = entryIndexAt(lines, t);
  if (i < 0) return null;
  const current = lines[i]!;
  if (t - current.start > RESTART_GRACE_SEC || i === 0) return current.start;
  return lines[i - 1]!.start;
}

/** The chapter playing at `t` (the last to start), or null before the first. */
export function chapterAt(chapters: readonly Chapter[], t: number): Chapter | null {
  const i = entryIndexAt(chapters, t);
  return i < 0 ? null : chapters[i]!;
}

/** Each start as a fraction of the duration, for the seek bar's ticks. Drops any past the end. */
export function tickFractions(starts: readonly number[], duration: number): number[] {
  if (!(duration > 0)) return [];
  const seen = new Set<number>();
  for (const s of starts) if (s >= 0 && s <= duration) seen.add(s / duration);
  return [...seen];
}

/**
 * Whether an Audio's timings (lines or Katha chapters) belong to the file at
 * the URL now. `timingsMatch` only looks at `lines`, and the Katha carries
 * chapters alone, so this applies the same Last-Modified rule to both.
 * Wanted in @dh/core as part of `timingsMatch`.
 */
export function audioTimingsMatch(audio: Audio, currentLastModified: string | null | undefined) {
  if (audio.lines?.length) return timingsMatch(audio, currentLastModified);
  if (!audio.chapters?.length || !audio.lastModified || !currentLastModified) return false;
  return Date.parse(audio.lastModified) === Date.parse(currentLastModified);
}

/** 0:42, 6:44, 1:02:03. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
