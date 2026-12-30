/**
 * Where SGPC keeps each day's recordings.
 *
 * SGPC publishes a dated file per day and keeps it, so past days can be played
 * too: the recitation at `hukamnamaaudio/SGPCNETddmmyy.mp3` (from 2 January 2016)
 * and the Katha at `kathaaudio/kathaddmmyy.mp3` (from 5 January 2013), both
 * checked in Dec 2026. Now and then it uploads a day's file again, so timings
 * go by its Last-Modified (`timingsMatch`). We stream from SGPC; nothing is copied.
 */
import type { Audio, Day } from "./day.ts";

export const AUDIO_KINDS = ["recitation", "katha"] as const;
export type AudioKind = (typeof AUDIO_KINDS)[number];

/** The first day SGPC has a file of each kind for (checked in Dec 2026). */
export const FIRST_RECORDED: Record<AudioKind, string> = {
  recitation: "2016-01-02",
  katha: "2013-01-05",
};

/** The first year with both recordings: a day before it may have only its text. */
export const RECORDED_SINCE = "2016";

const PATH: Record<AudioKind, string> = {
  recitation: "hukamnamaaudio/SGPCNET",
  katha: "kathaaudio/katha",
};

/** "2026-12-01" → "011226", SGPC's ddmmyy. */
function ddmmyy(date: string): string {
  const [y, m, d] = date.split("-");
  if (!y || !m || !d || y.length !== 4) throw new Error(`not a YYYY-MM-DD date: ${date}`);
  return `${d}${m}${y.slice(2)}`;
}

/** The dated SGPC file for a day's recitation or Katha. */
export function sgpcAudioUrl(date: string, kind: AudioKind): string {
  return `https://hs.sgpc.net/${PATH[kind]}${ddmmyy(date)}.mp3`;
}

/**
 * The day's recording of a kind: the stored entry (with its timings) when the
 * day has one, otherwise just the dated URL, which every day has whether or
 * not the poll has looked at it yet. Whether the file actually exists is for
 * the player (or a HEAD request) to find out.
 */
export function recordingFor(day: Pick<Day, "date" | "audio">, kind: AudioKind): Audio {
  return day.audio[kind] ?? { url: sgpcAudioUrl(day.date, kind) };
}
