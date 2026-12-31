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
import {
  type Audio as DayAudio,
  type Chapter,
  type Day,
  type LineTiming,
  chapterAt,
  heldVerseAt,
  lengthMatches,
  skipPosition,
  skipStops,
} from "@dh/core";
import { useSyncExternalStore } from "react";

import { dropKathaPlace, kathaPlace, keepKathaPlace } from "./katha-places.ts";

/**
 * How often to report position. The browser's `timeupdate` fires around 4 Hz and at its
 * own discretion, too coarse for line timings; kp-mono's player and app both use 100 ms.
 */
const STATUS_INTERVAL_MS = 100;
/** Nothing heard this long after asking to play: say so, rather than wait for ever. */
const START_WITHIN_MS = 15_000;
/** How often the place in a Katha is kept while it plays. */
const KEEP_EVERY_SEC = 5;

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
  /** The file's, as the page last checked it: a Katha's place belongs to one upload. */
  lastModified: string | null;
  title: string;
  /** Present only when they belong to the file at `url`. */
  lines?: readonly LineTiming[];
  chapters?: readonly Chapter[];
  /**
   * The recording as its day has it, when SGPC wouldn't say which file is at `url`. Once the
   * file has loaded, its timings become `lines` or `chapters` if it's as long as theirs was.
   *
   * Only once it's played, or cued by a link: with every opened day's recordings asked for
   * their length, Chrome on an Android emulator now and then loaded no audio at all (31 Dec 2026).
   */
  unproven?: DayAudio;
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
  /**
   * It couldn't be played (SGPC moved the file, or the network dropped). `play` tries again
   * from the same place.
   */
  failed: boolean;
  /** Where this Katha was carried on from, until the listener moves it. */
  carriedOn: number | null;
  /** The listener closed it: a link's cue doesn't bring it back when the day's timings arrive. */
  closed: boolean;
};

const initial: PlayerState = {
  track: null,
  playing: false,
  position: 0,
  duration: 0,
  starting: false,
  failed: false,
  carriedOn: null,
  closed: false,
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
/**
 * Where the file being loaded is to start, or null once it's there. A browser can't move a
 * file before it knows its length; and as one value, the next recording opened replaces it,
 * where a listener left waiting on the last one sent that one's minute to the next.
 */
let startAt: number | null = null;
/** This recording has been heard since it was opened: one only cued by a link leaves no place. */
let heard = false;
let keptAt = 0;
/** Running while it's asked to play and can't be heard yet. */
let waiting: ReturnType<typeof setTimeout> | undefined;
/**
 * Why it failed. A slow connection may only need longer, so it's left to go on loading; after
 * an error, or nothing heard a second time, it has to be loaded afresh.
 */
let trouble: "slow" | "broken" | null = null;
/** Counts the asks to play, so one cut short by the next doesn't speak for it. */
let asks = 0;

function report() {
  if (!el) return;
  const position = startAt ?? el.currentTime;
  const duration = Number.isFinite(el.duration) ? el.duration : state.duration;
  set({ position, duration, playing: !el.paused });
  announceLine();
  if (state.playing && Math.abs(position - keptAt) >= KEEP_EVERY_SEC) remember();
}

/** Keep where a Katha is, for next time. */
function remember() {
  const { track, position, duration } = state;
  if (!track || !heard) return;
  keptAt = position;
  if (track.kind === "katha" && position > 0 && duration > 0)
    keepKathaPlace({
      date: track.date,
      at: position,
      duration,
      // None on a day first stored since SGPC began refusing our server: its place stands
      // until SGPC says which file it has.
      lastModified: track.lastModified ?? "",
    });
}

function stopWaiting() {
  clearTimeout(waiting);
  if (state.starting) set({ starting: false });
}

function fail() {
  stopWaiting();
  // So it doesn't start by itself, later, under "couldn't be loaded".
  el?.pause();
  set({ failed: true, playing: false });
}

function audio(): HTMLAudioElement {
  if (el) return el;
  el = new Audio();
  el.preload = "metadata";
  // `crossOrigin` is deliberately not set: it would make the browser require CORS
  // headers, which SGPC doesn't send, and plain playback needs none.
  el.addEventListener("playing", () => {
    heard = true;
    trouble = null;
    stopWaiting();
    set({ failed: false });
    if (!timer) timer = setInterval(report, STATUS_INTERVAL_MS);
    report();
  });
  const stop = () => {
    // Asked to play again since it paused.
    if (!el?.paused) return;
    if (timer) clearInterval(timer);
    timer = null;
    stopWaiting();
    // One last report so the UI settles on the true paused position.
    report();
    remember();
  };
  el.addEventListener("pause", stop);
  el.addEventListener("ended", stop);
  el.addEventListener("loadedmetadata", () => {
    if (state.track?.unproven) set({ track: settled(state.track, el!.duration) });
    // A place past the end is another file's (SGPC has put up a shorter one): from the top.
    if (startAt && startAt < el!.duration) el!.currentTime = startAt;
    startAt = null;
    report();
  });
  el.addEventListener("error", () => {
    trouble = "broken";
    // One a link has only cued says nothing: Play loads it afresh, and says so if that fails.
    if (!el!.paused) fail();
  });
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
      artwork: [{ src: `/api/share/${t.date}/line`, sizes: "1080x1080", type: "image/png" }],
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

/** The track once its file has loaded, `seconds` long: `unproven` timings are the file's, or go. */
function settled({ unproven, ...track }: Track, seconds: number): Track {
  if (!unproven || !lengthMatches(unproven, seconds)) return track;
  return { ...track, lines: unproven.lines, chapters: unproven.chapters };
}

export const player = {
  /**
   * Load a track (or keep it, if it's already loaded) at `at` seconds; without it, a Katha
   * carries on from where it was left. `play: false` cues it without sound: what a shared
   * link does, since browsers block autoplay.
   */
  open(track: Track, { at, play = true }: { at?: number; play?: boolean } = {}) {
    const a = audio();
    if (!sameTrack(state.track, track)) {
      remember();
      stopWaiting();
      const place =
        at === undefined && track.kind === "katha"
          ? kathaPlace(track.date, track.lastModified)
          : null;
      const from = at ?? place?.at ?? 0;
      heard = false;
      keptAt = from;
      startAt = from;
      trouble = null;
      set({
        ...initial,
        track,
        position: from,
        duration: place?.duration ?? 0,
        carriedOn: place && from,
      });
      a.src = track.url;
      announcedVerse = undefined;
      announce();
    } else {
      // The same file, perhaps with timings that have arrived since: keep playing, and light its
      // lines if they're the file's.
      set({ track: Number.isNaN(a.duration) ? track : settled(track, a.duration) });
      // As when it loads: a place past the end is another file's, so the listener stays put.
      if (at !== undefined && !(at >= a.duration)) this.seek(at);
      // A link only points there: it hasn't been heard from.
      if (at !== undefined && !play) heard = false;
    }
    if (play) this.play();
  },
  play() {
    if (!el || !state.track) return;
    if (trouble === "broken") {
      trouble = null;
      startAt = state.position;
      el.src = state.track.url;
    }
    if (el.paused) {
      stopWaiting();
      set({ starting: true, failed: false });
      waiting = setTimeout(() => {
        trouble = trouble === "slow" ? "broken" : "slow";
        fail();
      }, START_WITHIN_MS);
    }
    const ask = ++asks;
    // A refused play (autoplay policy) must not leave the transport claiming to play.
    void el.play().catch(() => {
      if (ask !== asks) return;
      stopWaiting();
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
    if (startAt === null) el.currentTime = to;
    else startAt = to;
    set({ position: to, carriedOn: null });
    report();
  },
  /** From the beginning, forgetting the place. */
  startOver() {
    if (!el || !state.track) return;
    dropKathaPlace(state.track.date);
    this.seek(0);
    if (el.paused) this.play();
  },
  nudge(by: number) {
    this.seek(state.position + by);
  },
  /**
   * Next or previous line (recitation) or chapter (Katha); ±15 s when there are neither, and
   * on from the last (@dh/core's rule, the app's too).
   */
  skip(direction: 1 | -1) {
    const track = state.track;
    if (!track) return;
    this.seek(skipPosition(skipStops(track), state.position, direction));
  },
  /** Stop and forget the track: the mini player goes away. */
  close() {
    remember();
    stopWaiting();
    startAt = null;
    if (el) {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
    set({ ...initial, closed: true });
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  },
};
