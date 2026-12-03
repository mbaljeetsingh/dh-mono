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
  /** No file at SGPC for this day (or it couldn't be reached). */
  | "gone";

/** `currentLastModified` is the file's Last-Modified now, or null if there is no file. */
export function recordingState(audio: Audio, currentLastModified: string | null): RecordingState {
  if (!currentLastModified) return "gone";
  return timingsMatch(audio, currentLastModified) ? "timed" : "untimed";
}
