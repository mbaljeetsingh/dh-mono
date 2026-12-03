/**
 * The one player: state plus intent, after kp-mono's `packages/playback`, kept in this app
 * until a second surface needs it.
 *
 * A tiny store with selector subscriptions rather than React Context: position changes
 * ten times a second, and Context would re-render every consumer on each tick. With
 * `usePlayer(selector)` only the seek bar and the lit line follow the clock.
 *
 * The `<audio>` element is created on first use in the browser, never on the server
 * (Workers have no Audio), and nothing can unmount it.
 */
import type { Chapter, Day, LineTiming } from "@dh/core";
import { useSyncExternalStore } from "react";

import { heldVerseAt, chapterAt, skipTarget, stops } from "@/lib/timeline";

/**
 * How often to report position. The browser's `timeupdate` fires around 4 Hz and at its
 * own discretion, too coarse for line timings; kp-mono's player and app both use 100 ms.
 */
const STATUS_INTERVAL_MS = 100;

export type TrackKind = "recitation" | "katha";

export type Track = {
  /** The day this recording belongs to. */
  date: string;
  /**
   * That day in full: it keeps playing while other days are opened, and the side stage
   * and Now Playing show its shabad, not the page's.
   */
  day: Day;
  kind: TrackKind;
  url: string;
  title: string;
  /** Present only when they belong to the file at `url` (`recordingState` said "timed"). */
  lines?: readonly LineTiming[];
  chapters?: readonly Chapter[];
  /** Gurmukhi of each verse, for the lock screen's title. */
  verses: readonly string[];
};

export type PlayerState = {
  track: Track | null;
  playing: boolean;
  /** Seconds into the file. */
  position: number;
  duration: number;
  /** Between asking to play and the audio actually playing. */
  starting: boolean;
  /** The last load failed (SGPC moved or replaced the file, or the network dropped). */
  failed: boolean;
};

const initial: PlayerState = {
  track: null,
  playing: false,
  position: 0,
  duration: 0,
  starting: false,
  failed: false,
};

let state = initial;
const listeners = new Set<() => void>();

function set(patch: Partial<PlayerState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPlayerState(): PlayerState {
  return state;
}

/** Subscribe to a slice. Return primitives (or stable references) from the selector. */
export function usePlayer<T>(selector: (s: PlayerState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(initial),
  );
}

/** The verse lit at the current position: line timings for the recitation, chapters for Katha. */
export function litVerse(s: PlayerState, date: string): number | null {
  const t = s.track;
  if (!t || t.date !== date) return null;
  if (t.lines?.length) return heldVerseAt(t.lines, s.position);
  if (t.chapters?.length) return chapterAt(t.chapters, s.position)?.verse ?? null;
  return null;
}

// ---- the driver: one <audio>, Media Session ----

let el: HTMLAudioElement | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let announcedVerse: number | null | undefined;

function report() {
  if (!el) return;
  const position = el.currentTime;
  const duration = Number.isFinite(el.duration) ? el.duration : state.duration;
  set({ position, duration, playing: !el.paused });
  announceLine();
}

function audio(): HTMLAudioElement {
  if (el) return el;
  el = new Audio();
  el.preload = "metadata";
  // `crossOrigin` is deliberately not set: it would make the browser require CORS
  // headers, which SGPC doesn't send, and plain playback needs none.
  el.addEventListener("playing", () => {
    set({ starting: false, failed: false });
    if (!timer) timer = setInterval(report, STATUS_INTERVAL_MS);
    report();
  });
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    // One last report so the UI settles on the true paused position.
    report();
  };
  el.addEventListener("pause", stop);
  el.addEventListener("ended", stop);
  el.addEventListener("loadedmetadata", report);
  el.addEventListener("error", () => set({ failed: true, starting: false, playing: false }));
  mediaSessionHandlers();
  return el;
}

/**
 * The browser's lock screen and media keys: Android's media notification, macOS's Now
 * Playing, the keyboard's play/pause. The title is the line being read, as on the phone's
 * lock screen, and changes as the recitation moves.
 */
function announce() {
  if (!("mediaSession" in navigator) || !state.track) return;
  const t = state.track;
  const verse = litVerse(state, t.date);
  announcedVerse = verse;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: verse !== null ? (t.verses[verse] ?? t.title) : t.title,
      artist: `${t.title} · Sri Darbar Sahib`,
      album: "Hukamnama · Sri Darbar Sahib",
    });
  } catch {
    // A missing or refused widget must not stop the audio.
  }
}

function announceLine() {
  if (!state.track) return;
  const verse = litVerse(state, state.track.date);
  if (verse !== announcedVerse) announce();
  if ("mediaSession" in navigator && state.duration > 0) {
    try {
      navigator.mediaSession.setPositionState({
        duration: state.duration,
        position: Math.min(state.position, state.duration),
        playbackRate: el?.playbackRate ?? 1,
      });
    } catch {
      // Older browsers reject position state; the title and keys still work.
    }
  }
}

function mediaSessionHandlers() {
  if (!("mediaSession" in navigator)) return;
  const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
    ["play", () => player.play()],
    ["pause", () => player.pause()],
    ["previoustrack", () => player.skip(-1)],
    ["nexttrack", () => player.skip(1)],
    ["seekbackward", (d) => player.nudge(-(d.seekOffset ?? 10))],
    ["seekforward", (d) => player.nudge(d.seekOffset ?? 10)],
    ["seekto", (d) => d.seekTime !== undefined && player.seek(d.seekTime)],
  ];
  for (const [action, handler] of handlers) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Not every browser knows every action.
    }
  }
}

function sameTrack(a: Track | null, b: Track) {
  return a?.date === b.date && a.kind === b.kind && a.url === b.url;
}

function skipStops(track: Track): number[] {
  if (track.lines?.length) return stops(track.lines);
  if (track.chapters?.length) return stops(track.chapters);
  return [];
}

export const player = {
  /**
   * Load a track (or keep it, if it's already loaded) at `at` seconds. `play: false` cues
   * it without sound: what a shared link does, since browsers block autoplay.
   */
  open(track: Track, { at, play = true }: { at?: number; play?: boolean } = {}) {
    const a = audio();
    if (!sameTrack(state.track, track)) {
      set({ ...initial, track, position: at ?? 0, duration: 0 });
      a.src = track.url;
      announcedVerse = undefined;
      announce();
      if (at) {
        // Assigning src resets the clock; the seek lands once the file is seekable.
        const seek = () => {
          a.currentTime = at;
          report();
        };
        a.addEventListener("loadedmetadata", seek, { once: true });
      }
    } else {
      // The same file with timings that arrived since it started: keep playing, light lines.
      set({ track });
      if (at !== undefined) this.seek(at);
    }
    if (play) this.play();
  },
  play() {
    if (!el || !state.track) return;
    set({ starting: el.paused, failed: false });
    // A refused play (autoplay policy) must not leave the transport claiming to play.
    void el.play().catch(() => {
      set({ starting: false });
      report();
    });
  },
  pause() {
    el?.pause();
  },
  toggle() {
    if (!el) return;
    if (el.paused) this.play();
    else this.pause();
  },
  seek(seconds: number) {
    if (!el) return;
    const to = Math.max(0, state.duration ? Math.min(seconds, state.duration) : seconds);
    el.currentTime = to;
    set({ position: to });
    report();
  },
  nudge(by: number) {
    this.seek(state.position + by);
  },
  /** Next or previous line (recitation) or chapter (Katha); ±15 s when there are neither. */
  skip(direction: 1 | -1) {
    const track = state.track;
    if (!track) return;
    const starts = skipStops(track);
    if (!starts.length) return this.nudge(direction * 15);
    const to = skipTarget(starts, state.position, direction);
    if (to !== null) this.seek(to);
  },
  /** Stop and forget the track: the mini player goes away. */
  close() {
    if (el) {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
    set(initial);
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  },
};
