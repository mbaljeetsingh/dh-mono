/**
 * Whether a day's recording can be played, and whether its lines may light.
 *
 * SGPC overwrites hukamnama.mp3 and katha.mp3 at the same URLs every morning. So the
 * file at a day's URL is that day's only until the next one replaces it, and timings
 * made from one file are wrong for the next. The file's Last-Modified (read on the
 * server: SGPC sends no CORS headers, so the browser can't see it) settles both.
 */
import { type Audio, timingsMatch } from "@dh/core";

export type RecordingState =
  /** This day's file, and the timings were made from it: play and light lines. */
  | "timed"
  /** This day's file as far as we can tell, but no timings to trust: play only. */
  | "untimed"
  /** The file at the URL is another day's now. */
  | "gone";

/**
 * `currentLastModified` is the file's Last-Modified now (null if the check failed);
 * `isToday` is whether the day is today's date in Amritsar.
 */
export function recordingState(
  audio: Audio,
  currentLastModified: string | null,
  isToday: boolean,
): RecordingState {
  if (audio.lastModified && currentLastModified) {
    if (Date.parse(audio.lastModified) !== Date.parse(currentLastModified)) return "gone";
    return timedAgainst(audio, currentLastModified) ? "timed" : "untimed";
  }
  // Nothing to compare: the date is the only evidence the file is this day's.
  return isToday ? "untimed" : "gone";
}

/**
 * `timingsMatch` for line timings or Katha chapters. Core's version only looks at `lines`,
 * and Katha has chapters instead, so the same rule is applied to them here.
 */
export function timedAgainst(audio: Audio, currentLastModified: string | null): boolean {
  if (audio.lines?.length) return timingsMatch(audio, currentLastModified);
  if (!audio.chapters?.length || !audio.lastModified || !currentLastModified) return false;
  return Date.parse(audio.lastModified) === Date.parse(currentLastModified);
}
