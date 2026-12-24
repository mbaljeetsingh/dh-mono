/**
 * The one player instance, and the hooks that read it.
 *
 * Selectors are not optional: position updates ten times a second, so a
 * component reading the whole store would re-render at 10 Hz for as long as
 * anything plays. Read `verse`, `chapter` or `playing`; read `position` only
 * where a clock or seek bar is drawn.
 */
import { recordingFor, timingsMatch, type Cue, type Day } from "@dh/core";
import { useStore } from "zustand";

import { fetchImage } from "@/hooks/use-share";
import { longDate } from "@/utils/format-date";
import {
  createPlayerStore,
  type PlayerState,
  type Track,
  type TrackKind,
} from "@/utils/player-store";
import { mmkv } from "@/utils/storage";

import { isLocal, keptUri, localLastModified } from "./downloads";
import { createNativeAudioDriver } from "./driver";
import { listened } from "./listened";

/**
 * Dev only: a server holding copies of the day's audio, for when SGPC's file
 * has moved on from the one the fixture timings were made from. Files are
 * looked up as `hukamnama-YYYY-MM-DD.mp3` and `katha-YYYY-MM-DD.mp3`; the
 * server's own Last-Modified still decides whether lines light
 * (`scripts/serve-audio.ts` sets it from each file's mtime).
 */
export const DEV_AUDIO_BASE_KEY = "dh:dev-audio-base";

const FILE_PREFIX: Record<TrackKind, string> = { recitation: "hukamnama", katha: "katha" };

/** Where a recording plays from: the phone, if it's kept there (a saved day's download), or SGPC. */
function urlOf({ day, kind, audio }: Omit<Track, "url">): string {
  const devBase = __DEV__ ? mmkv.getString(DEV_AUDIO_BASE_KEY)?.trim() : undefined;
  return devBase
    ? `${devBase.replace(/\/$/, "")}/${FILE_PREFIX[kind]}-${day.date}.mp3`
    : (keptUri(day.date, kind, audio) ?? audio.url);
}

/**
 * What to load for a day's recitation or Katha: the stored recording with its timings, or
 * just the day's dated SGPC file. Every day has one (a missing file fails to load and the
 * player says so).
 */
export function trackFor(day: Day, kind: TrackKind): Track | null {
  const audio = recordingFor(day, kind);
  // The recording already in the player stays as loaded, streamed or from the phone, so a
  // download finishing mid-play doesn't make the next tap reload it (and dim the lines).
  const current = playerStore.getState().track;
  if (
    current?.day.date === day.date &&
    current.kind === kind &&
    (current.url === audio.url || isLocal(current.url))
  ) {
    return { day, kind, audio, url: current.url };
  }
  return { day, kind, audio, url: urlOf({ day, kind, audio }) };
}

/**
 * Whether the file at a URL is there, and its Last-Modified: SGPC's answer to a HEAD
 * request, or for a kept recording the one SGPC gave when it was downloaded, so lines
 * light offline. Null when SGPC can't be reached.
 */
async function check(url: string): Promise<{ ok: boolean; lastModified: string | null } | null> {
  const kept = localLastModified(url);
  if (kept !== undefined) return { ok: true, lastModified: kept };
  const res = await fetch(url, { method: "HEAD" }).catch(() => null);
  return res ? { ok: res.ok, lastModified: res.headers.get("last-modified") } : null;
}

/** Longer than Share waits for its image: nobody is held up by this one. */
const PICTURE_WAIT_MS = 30_000;

async function lastModifiedOf(url: string): Promise<string | null> {
  const answer = await check(url);
  if (!answer) throw new Error("couldn't reach the recording");
  return answer.ok ? answer.lastModified : null;
}

export const playerStore = createPlayerStore({
  driver: createNativeAudioDriver(
    (status) => playerStore.getState().onStatus(status),
    () => playerStore.getState().onError(),
  ),
  listened,
  lastModifiedOf,
  urlOf,
  // The lock screen's title is the line being read (blueprint screen 9).
  describe: (track, verse) => {
    const line = verse === null ? undefined : track.day.verses[verse]?.gurmukhi;
    const what = track.kind === "katha" ? "Katha" : "Hukamnama";
    return line
      ? { title: line, artist: `${what} · Sri Darbar Sahib` }
      : { title: `${what} · ${longDate(track.day.date)}`, artist: "Sri Darbar Sahib, Amritsar" };
  },
  // The day's line image. A file for each day (60 KB, in the cache): with one for all, a slow
  // download of the last day's could land in this one's.
  pictureOf: ({ day: { date } }) =>
    fetchImage(`/api/share/${date}/line`, `now-playing-${date}.png`, PICTURE_WAIT_MS),
});

export function usePlayer<T>(selector: (state: PlayerState) => T): T {
  return useStore(playerStore, selector);
}

/**
 * A link's `?t=` or `?line=` (Cue): the recording loaded at that moment, paused, as the
 * web cues it rather than plays it. Only when SGPC has the file, and for a line only when
 * the timings belong to it, since the line's time comes from them. Never over something
 * playing: the link points somewhere, it doesn't interrupt.
 */
export async function cueLink(day: Day, cue: Cue, exact: boolean): Promise<void> {
  if (cue.at === null) return;
  const track = trackFor(day, cue.kind);
  if (!track) return;
  const res = await check(track.url);
  if (!res?.ok) return;
  if (!exact && !timingsMatch(track.audio, res.lastModified)) return;
  if (playerStore.getState().playing) return;
  playerStore.getState().open(track, { startAt: cue.at, play: false });
}

/** Actions never change identity, so reading them causes no re-renders. */
export const player = {
  open: (...args: Parameters<PlayerState["open"]>) => playerStore.getState().open(...args),
  toggle: () => playerStore.getState().toggle(),
  play: () => playerStore.getState().play(),
  pause: () => playerStore.getState().pause(),
  seek: (seconds: number) => playerStore.getState().seek(seconds),
  startOver: () => playerStore.getState().startOver(),
};

/** The verse lit for this Day (by recitation or Katha), or null. */
export function useLitVerse(day: Day): number | null {
  return usePlayer((s) =>
    s.track?.day.date === day.date && s.track.day.shabad.id === day.shabad.id ? s.verse : null,
  );
}
