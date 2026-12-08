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
import type { Audio, Day } from "@dh/core";
import { heldVerseAt, timingIndexAt, timingsMatch } from "@dh/core";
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
}

export interface AudioDriver {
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

export interface PlayerDeps {
  driver: AudioDriver;
  /**
   * The Last-Modified of the file at `url` right now (a HEAD request on the
   * phone). The player can't report response headers, and SGPC sometimes
   * uploads a day's file again, so this is the only way to know the timings fit.
   */
  lastModifiedOf(url: string): Promise<string | null>;
  /** The lock-screen text for a track, with the line being read if one is lit. */
  describe(track: Track, verse: number | null): NowPlayingInfo;
}

export interface PlayerState {
  track: Track | null;
  position: number;
  duration: number;
  playing: boolean;
  /** Undefined until the HEAD request answers; null if it couldn't tell. */
  lastModified: string | null | undefined;
  /** The timings belong to the loaded file, so lines and chapters may light. */
  trusted: boolean;
  /** The verse being read (recitation) or explained (Katha), when trusted. */
  verse: number | null;
  /** Index into the Katha's chapters, when trusted. */
  chapter: number | null;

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
  onStatus(status: DriverStatus): void;
}

export function sameTrack(a: Track | null, b: Track | null): boolean {
  return !!a && !!b && a.day.date === b.day.date && a.kind === b.kind && a.url === b.url;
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
  const { driver } = deps;

  return createStore<PlayerState>()((set, get) => {
    /** Recompute the lit line at `position`, and retitle the lock screen if it moved. */
    function relight(position: number, patch: Partial<PlayerState> = {}) {
      const s = { ...get(), ...patch };
      const lit = litAt(s.track, s.trusted, position);
      const verseMoved = lit.verse !== get().verse;
      set({ ...patch, position, ...lit });
      if (verseMoved && s.track) driver.announce(deps.describe(s.track, lit.verse));
    }

    return {
      track: null,
      position: 0,
      duration: 0,
      playing: false,
      lastModified: undefined,
      trusted: false,
      verse: null,
      chapter: null,

      open(track, { startAt = 0, play = true } = {}) {
        if (sameTrack(get().track, track)) {
          // The same file, perhaps with timings that arrived since it was opened (the Day
          // was refreshed): take them, and check them against the file's Last-Modified.
          const { lastModified } = get();
          set({
            track,
            trusted: lastModified !== undefined && timingsMatch(track.audio, lastModified),
          });
          get().seek(startAt);
          if (play) get().play();
          return;
        }
        set({
          track,
          position: startAt,
          duration: track.audio.durationSec ?? 0,
          playing: false,
          lastModified: undefined,
          trusted: false,
          verse: null,
          chapter: null,
        });
        driver.load(track.url, startAt, deps.describe(track, null));
        if (play) driver.play();

        deps.lastModifiedOf(track.url).then(
          (lastModified) => {
            // A different track may have been opened while this was in flight.
            const current = get().track;
            if (!current || !sameTrack(current, track)) return;
            const trusted = timingsMatch(current.audio, lastModified);
            relight(get().position, { lastModified, trusted });
          },
          () => {
            if (sameTrack(get().track, track)) set({ lastModified: null, trusted: false });
          },
        );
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
        if (lastModified === null)
          deps.lastModifiedOf(track.url).then(
            (answer) => {
              const current = get().track;
              if (!current || !sameTrack(current, track)) return;
              relight(get().position, {
                lastModified: answer,
                trusted: timingsMatch(current.audio, answer),
              });
            },
            () => {},
          );
      },

      play() {
        if (!get().track) return;
        driver.play();
        set({ playing: true });
      },

      pause() {
        driver.pause();
        set({ playing: false });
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
        relight(t);
      },

      onStatus({ position, duration, playing }) {
        const patch: Partial<PlayerState> = { playing };
        if (duration > 0) patch.duration = duration;
        relight(position, patch);
      },
    };
  });
}

export type PlayerStore = ReturnType<typeof createPlayerStore>;
