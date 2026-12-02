/**
 * Which verse is being read at a given second: the one rule behind the lit
 * line in the app, the lock-screen title and the web player.
 *
 * Timings are sparse and can repeat a verse (the reader goes back over lines,
 * and reads the closing lines twice), so this looks up by time, never by
 * "next verse after the current one".
 */
import type { Audio, LineTiming } from "./day.ts";

/**
 * The verse index playing at `t` seconds, or null between timed stretches.
 * `lines` must be sorted by start, which the aligner guarantees.
 */
export function verseAt(lines: readonly LineTiming[], t: number): number | null {
  let lo = 0;
  let hi = lines.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const line = lines[mid]!;
    if (t < line.start) hi = mid - 1;
    else if (t >= line.end) lo = mid + 1;
    else return line.verse;
  }
  return null;
}

/** Where a verse is first read: the target of "play from here" and `?line=`. */
export function firstStartOf(lines: readonly LineTiming[], verse: number): number | null {
  return lines.find((l) => l.verse === verse)?.start ?? null;
}

/**
 * Whether these timings belong to the file at the URL right now. SGPC
 * overwrites the same URL daily, so compare the file's current Last-Modified
 * (from a HEAD request or the player) with the one the timings were made from.
 */
export function timingsMatch(
  audio: Audio,
  currentLastModified: string | null | undefined,
): boolean {
  if (!audio.lines?.length || !audio.lastModified || !currentLastModified) return false;
  return Date.parse(audio.lastModified) === Date.parse(currentLastModified);
}
