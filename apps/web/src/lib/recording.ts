/**
 * Whether a day's recording can be played, and whether its lines may light.
 *
 * Each day has its own dated file at SGPC (`@dh/core`'s `sgpcAudioUrl`), so any day can be
 * played, as long as the file is there. SGPC now and then uploads a day's file again, and
 * timings made from one upload are wrong for the next, so the file's current Last-Modified
 * (read on the server: SGPC sends no CORS headers) decides whether lines light. When SGPC
 * won't tell our server, the player goes by the file's length (`Track.unproven`).
 */
import { type Audio, type AudioKind, FIRST_RECORDED, timingsMatch } from "@dh/core";

export type RecordingState =
  /** The file is there and the timings were made from it: play and light lines. */
  | "timed"
  /** The file is there, but there are no timings for it (yet): play only. */
  | "untimed"
  /**
   * SGPC wouldn't tell our server (from 30 Dec 2026 it answered it 403, and every day's Play
   * was off, while listeners' own browsers were still served): play, and light lines if the
   * file turns out as long as the timed one.
   */
  | "unchecked"
  /** No file at SGPC for this day. */
  | "gone";

/**
 * What the server's check says of a day's file, for `recordingState`. Unanswered (undefined),
 * it may still be there, except on days from before SGPC kept recordings.
 */
export function checkedFile(
  date: string,
  kind: AudioKind,
  answer: string | null | undefined,
): string | null | undefined {
  return answer === undefined && date < FIRST_RECORDED[kind] ? null : answer;
}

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
