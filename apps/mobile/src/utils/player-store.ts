/**
 * The one player: what is loaded, where it is, and which line that is.
 *
 * kp-mono's arrangement (packages/playback): a Zustand store that never
 * imports expo-audio. Whatever makes sound sits behind `AudioDriver`, so the
 * rules here (when lines may light, when the lock screen is told) are tested
 * with a fake, and the native half (src/audio/driver.ts) stays thin.
 *
 * Position arrives ten times a second. Screens select `verse` and `chapter`,
 * which change a few times a minute, rather than `position`, so a lit line
 * costs one render per line, not ten a second.
 */
import type { Audio, Day, KathaPlace } from "@dh/core";
import { heldVerseAt, justCarriedOn, sameFile, timingIndexAt, timingsMatch } from "@dh/core";
import { createStore } from "zustand/vanilla";

export type TrackKind = "recitation" | "katha";

export interface Track {
  /** Which Day it belongs to; with `kind`, what makes two tracks the same. */
  day: Day;
  kind: TrackKind;
  audio: Audio;
  /** What is actually loaded: the Day's URL, or a dev copy of it (settings). */
  url: string;
}

/** What the lock screen and Control Center show. */
export interface NowPlayingInfo {
  title: string;
  artist: string;
  /** The day's picture, once it's known to load (`PlayerDeps.pictureOf`). */
  artworkUrl?: string;
}

export interface AudioDriver {
  /** Load and wait at `startAt`: nothing is heard, or reported, before the jump there lands. */
  load(url: string, startAt: number, info: NowPlayingInfo): void;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  /** Retitle the lock screen without touching playback. */
  announce(info: NowPlayingInfo): void;
}

export interface DriverStatus {
  position: number;
  duration: number;
  playing: boolean;
}

/** What this phone keeps of what was listened to (src/audio/listened.ts). */
export interface Listened {
  /** Where a day's Katha was left, if it wasn't finished. */
  place(date: string): KathaPlace | null;
  keep(place: KathaPlace): void;
  drop(date: string): void;
  /** The day's Hukamnama has been listened to. */
  heard(date: string): void;
}

export interface PlayerDeps {
  driver: AudioDriver;
  listened: Listened;
  /**
   * The Last-Modified of the file at `url` right now (a HEAD request on the
   * phone). The player can't report response headers, and SGPC sometimes
   * uploads a day's file again, so this is the only way to know the timings fit.
   */
  lastModifiedOf(url: string): Promise<string | null>;
  /** Where a recording is to be loaded from now: the phone, once it's downloaded, or SGPC. */
  urlOf(track: Track): string;
  /** The lock-screen text for a track, with the line being read if one is lit. */
  describe(track: Track, verse: number | null): NowPlayingInfo;
  /**
   * The day's picture for the lock screen, or null if it can't be had now. Only one that has
   * loaded here: given one that fails, iOS asks for it again on every status, ten a second.
   */
  pictureOf(track: Track): Promise<string | null>;
}

/** Nothing heard this long after asking to play: say so, rather than wait for ever. */
const START_WITHIN_MS = 15_000;
const KEEP_EVERY_SEC = 5;
/** The Hukamnama counts as listened to from here, the Katha's place too (@dh/core's keepPlace). */
const HEARD_SEC = 30;

export interface PlayerState {
  track: Track | null;
  position: number;
  duration: number;
  /** Asked to play and not paused since, whether or not it can be heard yet. */
  playing: boolean;
  /** Playing, but nothing of this recording has been heard yet: it's loading. */
  starting: boolean;
  /** It couldn't be played (no file, no connection). `play` tries again from the same place. */
  failed: boolean;
  /** Where this Katha was carried on from, until the listener moves it. */
  carriedOn: number | null;
  /** Undefined until the HEAD request answers; null if it couldn't tell. */
  lastModified: string | null | undefined;
  /** The timings belong to the loaded file, so lines and chapters may light. */
  trusted: boolean;
  /** The verse being read (recitation) or explained (Katha), when trusted. */
  verse: number | null;
  /** Index into the Katha's chapters, when trusted. */
  chapter: number | null;

  /**
   * Load a recording, or keep the one loaded. A link's moment or a line's time is given as
   * `startAt`; without it a Katha carries on from where it was left.
   */
  open(track: Track, options?: { startAt?: number; play?: boolean }): void;
  /**
   * The same recording with what a newer copy of its Day brought (timings that arrived while
   * it played): taken where it is, without a seek or a reload. Ignored for any other track.
   */
  update(track: Track): void;
  play(): void;
  pause(): void;
  toggle(): void;
  seek(seconds: number): void;
  /** From the beginning, forgetting the place. */
  startOver(): void;
  onStatus(status: DriverStatus): void;
  onError(): void;
}

export function sameTrack(a: Track | null, b: Track | null): boolean {
  return !!a && !!b && a.day.date === b.day.date && a.kind === b.kind && a.url === b.url;
}

/** It has played to its end, where the player only sits: playing it again starts it over. */
function ended({ position, duration }: PlayerState): boolean {
  return duration > 0 && position >= duration - 1;
}

/** Nothing to go on with: nothing loaded, or a Hukamnama heard to its end. */
export function isIdle(s: PlayerState): boolean {
  return !s.track || (s.track.kind === "recitation" && !s.playing && ended(s));
}

/** Which verse and chapter are lit at `t`, if the timings can be trusted. */
export function litAt(
  track: Track | null,
  trusted: boolean,
  t: number,
): { verse: number | null; chapter: number | null } {
  if (!track || !trusted) return { verse: null, chapter: null };
  const { lines, chapters } = track.audio;
  if (track.kind === "recitation" || lines?.length) {
    // Held through the pause between two lines, as on the web, so the lit line doesn't flicker.
    return { verse: lines ? heldVerseAt(lines, t) : null, chapter: null };
  }
  const i = chapters ? timingIndexAt(chapters, t) : -1;
  return { verse: i < 0 ? null : (chapters![i]!.verse ?? null), chapter: i < 0 ? null : i };
}

export function createPlayerStore(deps: PlayerDeps) {
  const { driver, listened } = deps;

  return createStore<PlayerState>()((set, get) => {
    /** This recording has been heard since it was opened. One only cued by a link leaves no place. */
    let heard = false;
    /** The player has said how long it is. Until then it's the day's word, maybe of an earlier upload. */
    let measured = false;
    let keptAt = 0;
    /** The place this Katha carried on from. It holds only in the file it was made in. */
    let carried: KathaPlace | null = null;
    let picture: string | null = null;
    /** Running while it's asked to play and can't be heard yet. */
    let waiting: ReturnType<typeof setTimeout> | undefined;
    /**
     * Why it failed. A slow connection may only need longer, so it's left to go on loading;
     * after an error, or nothing heard a second time, it has to be loaded afresh.
     */
    let trouble: "slow" | "broken" | null = null;

    // Every title carries the picture: iOS takes it off with one that doesn't.
    const info = (track: Track, verse: number | null): NowPlayingInfo => ({
      ...deps.describe(track, verse),
      ...(picture && { artworkUrl: picture }),
    });

    function stopWaiting() {
      clearTimeout(waiting);
      waiting = undefined;
    }

    function fail() {
      stopWaiting();
      // So it doesn't start by itself, later, under "couldn't be loaded".
      driver.pause();
      set({ playing: false, starting: false, failed: true });
    }

    /** Keep where this is, for next time. */
    function remember() {
      const { track, position, duration, lastModified } = get();
      if (!track || !heard) return;
      keptAt = position;
      if (track.kind === "recitation") {
        if (position >= HEARD_SEC) listened.heard(track.day.date);
        return;
      }
      // Without an answer from SGPC, the file the day was made from is the likeliest.
      const file = lastModified ?? track.audio.lastModified;
      if (duration > 0 && position > 0 && file)
        listened.keep({ date: track.day.date, at: position, duration, lastModified: file });
    }

    /** Ask SGPC which file it is now. Until it answers, what it last said stands. */
    function askFile(track: Track) {
      deps.lastModifiedOf(track.url).then(
        (lastModified) => identify(track, lastModified),
        () => {
          const { track: current, lastModified = null } = get();
          if (sameTrack(current, track)) set({ lastModified });
        },
      );
    }

    /** Which file it is, once SGPC has said: checks the timings against it, and the place. */
    function identify(track: Track, lastModified: string | null) {
      const { track: current, position, carriedOn } = get();
      // A different track may have been opened while this was in flight.
      if (!current || !sameTrack(current, track)) return;
      relight(position, { lastModified, trusted: timingsMatch(current.audio, lastModified) });
      if (!carried || !lastModified || sameFile(carried, lastModified)) return;
      // SGPC has put up another file since: a place in the old one means nothing here.
      carried = null;
      listened.drop(track.day.date);
      if (justCarriedOn(carriedOn, position)) get().seek(0);
      // Moved by the listener, or known only after a while of listening: left where it is.
      else remember();
    }

    /** Recompute the lit line at `position`, and retitle the lock screen if it moved. */
    function relight(position: number, patch: Partial<PlayerState> = {}) {
      const s = { ...get(), ...patch };
      const lit = litAt(s.track, s.trusted, position);
      const verseMoved = lit.verse !== get().verse;
      set({ ...patch, position, ...lit });
      if (verseMoved && s.track) driver.announce(info(s.track, lit.verse));
    }

    return {
      track: null,
      position: 0,
      duration: 0,
      playing: false,
      starting: false,
      failed: false,
      carriedOn: null,
      lastModified: undefined,
      trusted: false,
      verse: null,
      chapter: null,

      open(track, options = {}) {
        const { startAt, play = true } = options;
        if (sameTrack(get().track, track)) {
          // The same file, perhaps with timings that arrived since it was opened (the Day
          // was refreshed): take them, and check them against the file's Last-Modified.
          const { lastModified } = get();
          set({
            track,
            trusted: lastModified !== undefined && timingsMatch(track.audio, lastModified),
          });
          if (startAt !== undefined) get().seek(startAt);
          if (play) get().play();
          // A link only points there: it hasn't been heard from.
          else if (startAt !== undefined) heard = false;
          return;
        }
        remember();
        stopWaiting();
        const place =
          startAt === undefined && track.kind === "katha" ? listened.place(track.day.date) : null;
        const from = startAt ?? place?.at ?? 0;
        heard = false;
        measured = false;
        keptAt = from;
        carried = place;
        picture = null;
        trouble = null;
        set({
          track,
          position: from,
          // The place's first: it is of the file last played, and the day may still have the
          // length of a shorter one from before it, past whose end the place would seem to be.
          duration: place?.duration ?? track.audio.durationSec ?? 0,
          playing: false,
          starting: false,
          failed: false,
          carriedOn: place && from,
          lastModified: undefined,
          trusted: false,
          verse: null,
          chapter: null,
        });
        driver.load(track.url, from, info(track, null));
        if (play) get().play();

        void deps.pictureOf(track).then((url) => {
          if (!url || !sameTrack(get().track, track)) return;
          picture = url;
          driver.announce(info(track, get().verse));
        });

        askFile(track);
      },

      update(track) {
        if (!sameTrack(get().track, track)) return;
        const { lastModified } = get();
        relight(get().position, {
          track,
          trusted: lastModified !== undefined && timingsMatch(track.audio, lastModified),
        });
        // The check when it opened failed (offline for a moment): ask again, or lines that
        // have just arrived would never light.
        if (lastModified === null) askFile(track);
      },

      play() {
        const { track: loaded, failed, verse } = get();
        if (!loaded) return;
        // Left at its end, it would pass for a file that won't load.
        if (measured && ended(get())) get().seek(0);
        if (trouble === "broken") {
          trouble = null;
          const track = { ...loaded, url: deps.urlOf(loaded) };
          set({ track });
          driver.load(track.url, get().position, info(track, verse));
          askFile(track);
        }
        driver.play();
        set({ playing: true, starting: !heard || failed, failed: false });
        stopWaiting();
        waiting = setTimeout(() => {
          trouble = trouble === "slow" ? "broken" : "slow";
          fail();
        }, START_WITHIN_MS);
      },

      pause() {
        stopWaiting();
        driver.pause();
        set({ playing: false, starting: false });
        remember();
      },

      toggle() {
        if (get().playing) get().pause();
        else get().play();
      },

      seek(seconds) {
        const max = get().duration || Number.POSITIVE_INFINITY;
        const t = Math.min(Math.max(0, seconds), max);
        driver.seek(t);
        // Moved now rather than on the next status, so the lit line and the
        // seek bar don't jump back for a tenth of a second.
        relight(t, { carriedOn: null });
      },

      startOver() {
        const { track } = get();
        if (!track) return;
        listened.drop(track.day.date);
        get().seek(0);
        if (!get().playing) get().play();
      },

      onStatus({ position, duration, playing }) {
        const paused = get().playing && !playing && waiting === undefined;
        const patch: Partial<PlayerState> = { playing: playing || waiting !== undefined };
        // By the clock: iOS says it's playing as soon as it may, with nothing yet to be heard.
        if (playing && position !== get().position) {
          heard = true;
          trouble = null;
          stopWaiting();
          Object.assign(patch, { starting: false, failed: false });
        }
        if (duration > 0) {
          measured = true;
          patch.duration = duration;
        }
        relight(position, patch);
        // Also when something else paused it: a call, the lock screen, the end of the file.
        if (paused || (playing && Math.abs(position - keptAt) >= KEEP_EVERY_SEC)) remember();
      },

      onError() {
        trouble = "broken";
        if (get().track) fail();
      },
    };
  });
}

export type PlayerStore = ReturnType<typeof createPlayerStore>;
