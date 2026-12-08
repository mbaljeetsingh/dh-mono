/**
 * Read-along that arrives while its recording plays. A recording opened before its timings
 * existed (today's, minutes after SGPC put it up; a past day nobody had opened) plays on
 * without lit lines, and the player holds the Day it was opened with. The website asks again
 * every 30 s and lights the lines in place (apps/web/src/lib/use-recordings.ts); so does the
 * app, through hooks/use-timings-watch.ts. Before, the lines lit only once the day was
 * opened again, though the page under the player already had them.
 *
 * Plain TypeScript, tested with `vp test`.
 */
import { type Audio, type Day, READ_ALONG_WATCH_EVERY_MS, READ_ALONG_WATCH_FOR_MS } from "@dh/core";

import type { Track } from "./player-store.ts";

/** How often, and for how long, to ask while a recording plays without read-along: the website's. */
export const WATCH_EVERY_MS = READ_ALONG_WATCH_EVERY_MS;
export const WATCH_FOR_MS = READ_ALONG_WATCH_FOR_MS;

const timed = (audio: Audio | undefined) => !!(audio?.lines?.length || audio?.chapters?.length);

/** The date to ask for again: the loaded recording's day, while it has no read-along. */
export function untimedDate(track: Track | null): string | null {
  return track && !timed(track.audio) ? track.day.date : null;
}

/** Which recording a watch is for: each gets its own window (today's Katha comes hours after the recitation). */
export function watchKey(track: Track | null): string | null {
  return track && !timed(track.audio) ? `${track.day.date} ${track.kind} ${track.audio.url}` : null;
}

/**
 * The loaded track as a newer copy of its day has it, when that copy brings the timings it
 * lacked for the same recording (SGPC's URL; what's loaded may be a download of it). Null
 * when it brings nothing new.
 */
export function arrived(track: Track, day: Day): Track | null {
  const audio = day.audio[track.kind];
  if (day.date !== track.day.date || timed(track.audio) || !timed(audio)) return null;
  if (audio!.url !== track.audio.url) return null;
  return { ...track, day, audio: audio! };
}
