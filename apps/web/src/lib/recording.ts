/**
 * Whether a day's recording can be played, and whether its lines may light.
 *
 * Each day has its own dated file at SGPC (`@dh/core`'s `sgpcAudioUrl`), so any day can be
 * played, as long as the file is there. SGPC now and then uploads a day's file again, and
 * timings made from one upload are wrong for the next, so the file's current Last-Modified
 * (read on the server: SGPC sends no CORS headers) decides whether lines light.
 */
import { type Audio, timingsMatch } from "@dh/core";

export type RecordingState =
  /** The file is there and the timings were made from it: play and light lines. */
  | "timed"
  /** The file is there, but there are no timings for it (yet): play only. */
  | "untimed"
  /**
   * SGPC wouldn't tell our server (from 30 Dec 2026 it answered it 403, and every day's Play
   * was off, while listeners' own browsers were still served): play only.
   */
  | "unchecked"
  /** No file at SGPC for this day. */
  | "gone";

/**
 * `currentLastModified` is the file's Last-Modified now, null if there is no file, or
 * undefined if that couldn't be found out.
 */
export function recordingState(
  audio: Audio,
  currentLastModified: string | null | undefined,
): RecordingState {
  if (currentLastModified === undefined) return "unchecked";
  if (!currentLastModified) return "gone";
  return timingsMatch(audio, currentLastModified) ? "timed" : "untimed";
}
