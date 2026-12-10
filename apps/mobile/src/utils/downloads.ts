/**
 * Recordings kept on this phone, to listen to without a connection: which are here, which
 * are on their way, and the rules around them.
 *
 * A recording is kept only for a saved day (the ♥): tapping ↓ saves the day if it isn't yet,
 * and un-saving it deletes them. Each kind is downloaded on its own.
 * The day's text and timings are already on the phone (every day the app fetches is kept),
 * so a kept recording plays offline with its lines lit: the Last-Modified SGPC gave when
 * it was downloaded is kept with it, and the timings are checked against that, as they are
 * against a HEAD request for a streamed file.
 *
 * Like the player (player-store.ts), a Zustand store that never imports the native file
 * system: whatever moves bytes sits behind `Downloader` (src/audio/downloads.ts), so these
 * rules are tested with a fake.
 *
 * Files are named by date and kind, never stored as full paths: iOS moves the app's folder
 * when the app updates, and a stored `file://` path would then point at nothing. Each
 * download gets a name of its own (a stamp after the date and kind), so a fresh copy never
 * overwrites one the player may be reading, and a late answer for an earlier attempt can't
 * touch the file of the one after it.
 */
import { createStore } from "zustand/vanilla";

import type { TrackKind } from "./player-store.ts";

export const DOWNLOADS_KEY = "dh:downloads";

/** A recording on the phone. */
export interface Kept {
  date: string;
  kind: TrackKind;
  /** SGPC's URL it was downloaded from. */
  url: string;
  /** Its file in the downloads folder. */
  name: string;
  /** SGPC's Last-Modified at the time: what the timings are checked against, offline too. */
  lastModified: string | null;
  bytes: number;
}

/** A download not finished: on its way, or stopped (the app was closed, the signal went). */
export interface Unfinished {
  date: string;
  kind: TrackKind;
  url: string;
  state: "loading" | "stopped";
  /** How far it got, 0 to 1; null while the size isn't known. */
  fraction: number | null;
  lastModified: string | null;
  bytes: number | null;
  /** The file this attempt downloads to (its part file until it's complete). */
  name: string;
  /** The file system's saved state of a paused download, to carry on where it stopped. */
  resume?: string;
}

export type DownloadView =
  | { state: "none" }
  | { state: "loading" | "stopped"; fraction: number | null }
  | { state: "kept"; bytes: number };

export interface Transfer {
  /** True once the file is complete, false if it was paused. Rejects when it fails. */
  done: Promise<boolean>;
  /** Pause, and give back what it takes to carry on later (undefined if it can't). */
  pause(): Promise<string | undefined>;
  cancel(): void;
}

export interface Downloader {
  /** SGPC's answer for the file; null when it couldn't be reached. */
  head(
    url: string,
  ): Promise<{ ok: boolean; lastModified: string | null; bytes: number | null } | null>;
  /** Download to `name`'s part file, or carry on a paused one from `resume`. */
  start(
    url: string,
    name: string,
    onProgress: (written: number, total: number) => void,
    resume?: string,
  ): Transfer;
  /** Move the finished part file into place as `name`. */
  finish(name: string): void;
  exists(name: string): boolean;
  /** Delete `name` and its part file, whichever are there. */
  remove(name: string): void;
  /** Every file in the downloads folder. */
  list(): string[];
}

export interface DownloadsDeps {
  downloader: Downloader;
  storage: { get(): string | undefined; set(value: string): void };
  /** The dates of saved days: a recording is kept only for one of them. */
  savedDates(): Set<string>;
  /** A new file name for a download (tests pass a predictable one). */
  newName?: (date: string, kind: TrackKind) => string;
}

export interface DownloadsState {
  kept: Record<string, Kept>;
  unfinished: Record<string, Unfinished>;
  /** `lastModified`: the Day's, when known; a kept file older than it is downloaded again. */
  download(date: string, kind: TrackKind, url: string, lastModified?: string | null): Promise<void>;
  stop(date: string, kind: TrackKind): Promise<void>;
  resume(date: string, kind: TrackKind): Promise<void>;
  remove(date: string, kind: TrackKind): void;
  /** Throw away a stopped download's part file; a copy already kept stays. */
  discard(date: string, kind: TrackKind): void;
  removeDay(date: string): void;
  /** The app is going to the background: pause what's downloading, so it can carry on. */
  suspend(): Promise<void>;
  /** Back at the front: carry on what `suspend` paused. */
  wake(): Promise<void>;
}

const KINDS: readonly TrackKind[] = ["recitation", "katha"];

export const downloadKey = (date: string, kind: TrackKind) => `${date}/${kind}`;
/** A download's file: `2026-12-05-katha-<stamp>.mp3` (names from before stamps have none). */
export const fileName = (date: string, kind: TrackKind, stamp?: string) =>
  stamp ? `${date}-${kind}-${stamp}.mp3` : `${date}-${kind}.mp3`;
const isNameFor = (name: unknown, date: string, kind: TrackKind) =>
  typeof name === "string" &&
  (name === fileName(date, kind) || new RegExp(`^${date}-${kind}-[a-z0-9]+\\.mp3$`).test(name));

let counter = 0;
const stampedName = (date: string, kind: TrackKind) =>
  fileName(date, kind, `${Date.now().toString(36)}${(counter++).toString(36)}`);
export const PART = ".part";

/**
 * Whether a kept file is still the day's recording. SGPC sometimes uploads a day's file again
 * under the same URL (15 Jun 2025's carries 19 Jun): once the Day has a newer file's
 * Last-Modified than the copy on the phone, that copy is an old upload, so it isn't played
 * and ↓ comes back. A copy newer than the Day's (the Day not yet caught up) is the file at
 * SGPC now, so it stays.
 */
export function isCurrent(kept: Kept, url: string, lastModified?: string | null): boolean {
  if (kept.url !== url) return false;
  if (!lastModified || !kept.lastModified) return true;
  return !(Date.parse(lastModified) > Date.parse(kept.lastModified));
}

export function viewOf(
  state: Pick<DownloadsState, "kept" | "unfinished">,
  date: string,
  kind: TrackKind,
  audio?: { url: string; lastModified?: string | null },
): DownloadView {
  const key = downloadKey(date, kind);
  const u = state.unfinished[key];
  if (u) return { state: u.state, fraction: u.fraction };
  const kept = state.kept[key];
  if (kept && (!audio || isCurrent(kept, audio.url, audio.lastModified))) {
    return { state: "kept", bytes: kept.bytes };
  }
  return { state: "none" };
}

/** What a saved day's recordings take on the phone, and whether it has any (kept or coming). */
export function dayUsage(state: Pick<DownloadsState, "kept" | "unfinished">, date: string) {
  let bytes = 0;
  let any = false;
  for (const kind of KINDS) {
    const key = downloadKey(date, kind);
    if (state.kept[key]) bytes += state.kept[key].bytes;
    if (state.kept[key] || state.unfinished[key]) any = true;
  }
  return { bytes, any };
}

/** "5.5 MB", "36 MB": a size as people read it in a dialog. */
export function formatBytes(bytes: number): string {
  const mb = bytes / 1_000_000;
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${mb < 10 ? mb.toFixed(1).replace(/\.0$/, "") : Math.round(mb)} MB`;
}

const isDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Entries that hold up, keyed as they should be: anything else is dropped, never trusted. */
function entries<T extends { date: string; kind: TrackKind; url: string }>(
  value: unknown,
  ok: (entry: T) => boolean,
): Record<string, T> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, T> = {};
  for (const entry of Object.values(value as Record<string, T>)) {
    if (
      entry &&
      typeof entry === "object" &&
      isDate(entry.date) &&
      KINDS.includes(entry.kind) &&
      typeof entry.url === "string" &&
      ok(entry)
    )
      out[downloadKey(entry.date, entry.kind)] = entry;
  }
  return out;
}

function parse(raw: string | undefined) {
  try {
    const value = (raw ? JSON.parse(raw) : {}) as { kept?: unknown; unfinished?: unknown };
    return {
      kept: entries<Kept>(
        value.kept,
        (k) => isNameFor(k.name, k.date, k.kind) && typeof k.bytes === "number",
      ),
      unfinished: Object.fromEntries(
        Object.entries(entries<Unfinished>(value.unfinished, () => true)).map(([key, u]) => [
          key,
          // Stored before each download had its own name.
          isNameFor(u.name, u.date, u.kind) ? u : { ...u, name: fileName(u.date, u.kind) },
        ]),
      ),
    };
  } catch {
    return { kept: {}, unfinished: {} };
  }
}

export function createDownloads(deps: DownloadsDeps) {
  const { downloader } = deps;
  const newName = deps.newName ?? stampedName;
  /** Transfers running in this session; a stored "loading" with none was cut off. */
  const live = new Map<string, Transfer>();
  /** Paused because the app left the front, to carry on when it's back. */
  const suspended = new Set<string>();
  /** Pauses still under way: carrying on waits for them. */
  const pausing = new Map<string, Promise<unknown>>();
  /**
   * The current attempt at each recording. A HEAD answered late, or a cancelled transfer
   * settling, belongs to an earlier attempt and changes nothing.
   */
  const attempts = new Map<string, object>();

  // Square what was stored with what's on disk: a file the phone cleared (the downloads
  // folder is a cache, so it may) goes back to ↓, and anything for a day no longer saved,
  // or left from a download that never finished or a copy since replaced, is deleted. This
  // runs as the app starts, so nothing here may throw: if the folder can't be read, start
  // empty and delete nothing.
  let kept: Record<string, Kept> = {};
  let unfinished: Record<string, Unfinished> = {};
  try {
    const stored = parse(deps.storage.get());
    const saved = deps.savedDates();
    for (const [key, k] of Object.entries(stored.kept)) {
      if (saved.has(k.date) && downloader.exists(k.name)) kept[key] = k;
      else downloader.remove(k.name);
    }
    for (const [key, u] of Object.entries(stored.unfinished)) {
      if (saved.has(u.date)) unfinished[key] = { ...u, state: "stopped" };
      else downloader.remove(u.name);
    }
    const wanted = new Set<string>();
    for (const k of Object.values(kept)) wanted.add(k.name);
    for (const u of Object.values(unfinished)) wanted.add(u.name + PART);
    for (const name of downloader.list()) if (!wanted.has(name)) downloader.remove(name);
  } catch {
    kept = {};
    unfinished = {};
  }

  return createStore<DownloadsState>()((set, get) => {
    const persist = () => {
      const { kept, unfinished } = get();
      // Progress is not worth a write every few kilobytes; it's saved with each change of state.
      deps.storage.set(JSON.stringify({ kept, unfinished }));
    };
    const patchUnfinished = (key: string, patch: Partial<Unfinished> | null) =>
      set((s) => {
        const { [key]: current, ...rest } = s.unfinished;
        if (!patch) return { unfinished: rest };
        if (!current) return {};
        return { unfinished: { ...rest, [key]: { ...current, ...patch } } };
      });

    /** Ask SGPC for the file's date and size, then fetch it from the start, to a new file. */
    async function begin(date: string, kind: TrackKind, url: string) {
      const key = downloadKey(date, kind);
      const attempt = {};
      attempts.set(key, attempt);
      // A stopped download that couldn't be carried on: its part file is no use now.
      const before = get().unfinished[key];
      if (before) downloader.remove(before.name);
      set((s) => ({
        unfinished: {
          ...s.unfinished,
          [key]: {
            date,
            kind,
            url,
            state: "loading",
            fraction: 0,
            lastModified: null,
            bytes: null,
            name: newName(date, kind),
          },
        },
      }));
      persist();
      const head = await downloader.head(url);
      // A later attempt, a removal, or a stop (the ring tapped, the app sent away) while
      // asking: go no further.
      if (attempts.get(key) !== attempt || get().unfinished[key]?.state !== "loading") return;
      if (head && !head.ok) {
        // SGPC hasn't got it (any more): nothing to keep.
        patchUnfinished(key, null);
        persist();
        return;
      }
      if (!head) {
        patchUnfinished(key, { state: "stopped" });
        persist();
        return;
      }
      patchUnfinished(key, { lastModified: head.lastModified, bytes: head.bytes });
      await run(key);
    }

    async function run(key: string, resume?: string) {
      const u = get().unfinished[key];
      if (!u || live.has(key)) return;
      const { name } = u;
      let shown = -1;
      let transfer: Transfer;
      try {
        transfer = downloader.start(
          u.url,
          name,
          (written, total) => {
            if (live.get(key) !== transfer) return;
            const size = total > 0 ? total : (get().unfinished[key]?.bytes ?? 0);
            const fraction = size > 0 ? Math.min(1, written / size) : null;
            // A change of a whole percent is enough to redraw the ring.
            const step = fraction === null ? -1 : Math.floor(fraction * 100);
            if (step === shown) return;
            shown = step;
            patchUnfinished(key, { fraction });
          },
          resume,
        );
      } catch {
        // Couldn't even start (resume data from an older session the phone won't take, a
        // part file it can't clear): stopped, so ↻ starts it afresh rather than the ring
        // spinning on nothing.
        patchUnfinished(key, { state: "stopped", resume: undefined });
        persist();
        return;
      }
      live.set(key, transfer);
      // Still this recording's transfer: not paused, removed, or replaced by a later attempt
      // (each of which takes it out of `live` first).
      const settle = () => {
        const mine = live.get(key) === transfer;
        if (mine) live.delete(key);
        return mine;
      };
      try {
        const complete = await transfer.done;
        const mine = settle();
        if (!complete) return; // paused: stop() or suspend() has said so
        const now = get().unfinished[key];
        // Removed, the day un-saved, or overtaken while it came in: not kept. Its file is its
        // own, so deleting it can't touch another attempt's.
        if (!mine || !now || now.name !== name || !deps.savedDates().has(now.date)) {
          downloader.remove(name);
          if (mine && now?.name === name) {
            patchUnfinished(key, null);
            persist();
          }
          return;
        }
        downloader.finish(name);
        // A copy this replaces (SGPC uploaded the file again) is left where it is: the player
        // may be reading it. The next launch deletes it, as a file nothing lists.
        set((s) => {
          const { [key]: _, ...rest } = s.unfinished;
          return {
            unfinished: rest,
            kept: {
              ...s.kept,
              [key]: {
                date: now.date,
                kind: now.kind,
                url: now.url,
                name,
                lastModified: now.lastModified,
                bytes: now.bytes ?? 0,
              },
            },
          };
        });
        persist();
      } catch {
        // Cancelled by remove() or a failed pause (no longer this recording's transfer): the
        // one that took it out of `live` has said what happens. Otherwise it failed (no
        // signal), and waits for ↻, which starts it again.
        if (!settle()) return;
        if (get().unfinished[key]?.name === name) {
          patchUnfinished(key, { state: "stopped", resume: undefined });
          persist();
        }
      }
    }

    async function pause(key: string): Promise<boolean> {
      const transfer = live.get(key);
      if (!transfer) {
        // Still asking SGPC about the file (begin): stopped now, and begin goes no further.
        if (get().unfinished[key]?.state !== "loading") return false;
        patchUnfinished(key, { state: "stopped", resume: undefined });
        persist();
        return true;
      }
      // The attempt being paused: by the time the pause answers, the day may have been un-saved
      // and downloaded again, and that new attempt must be left alone.
      const name = get().unfinished[key]?.name;
      live.delete(key);
      const pausing_ = transfer.pause();
      pausing.set(key, pausing_);
      const resume = await pausing_;
      if (pausing.get(key) === pausing_) pausing.delete(key);
      if (name === undefined || get().unfinished[key]?.name !== name) return false;
      patchUnfinished(key, { state: "stopped", resume });
      persist();
      return true;
    }

    return {
      kept,
      unfinished,

      async download(date, kind, url, lastModified) {
        const key = downloadKey(date, kind);
        const kept = get().kept[key];
        if ((kept && isCurrent(kept, url, lastModified)) || get().unfinished[key]) return;
        if (!deps.savedDates().has(date)) return;
        await begin(date, kind, url);
      },

      async stop(date, kind) {
        await pause(downloadKey(date, kind));
      },

      async resume(date, kind) {
        const key = downloadKey(date, kind);
        const u = get().unfinished[key];
        if (!u || u.state !== "stopped" || live.has(key) || pausing.has(key)) return;
        if (!u.resume) return begin(u.date, u.kind, u.url);
        patchUnfinished(key, { state: "loading", resume: undefined });
        persist();
        await run(key, u.resume);
      },

      remove(date, kind) {
        const key = downloadKey(date, kind);
        attempts.delete(key);
        suspended.delete(key);
        const transfer = live.get(key);
        live.delete(key);
        const { kept: k, unfinished: u } = {
          kept: get().kept[key],
          unfinished: get().unfinished[key],
        };
        set((s) => {
          const { [key]: _k, ...kept } = s.kept;
          const { [key]: _u, ...unfinished } = s.unfinished;
          return { kept, unfinished };
        });
        transfer?.cancel();
        if (k) downloader.remove(k.name);
        if (u) downloader.remove(u.name);
        persist();
      },

      discard(date, kind) {
        const key = downloadKey(date, kind);
        const u = get().unfinished[key];
        if (!u) return;
        attempts.delete(key);
        suspended.delete(key);
        const transfer = live.get(key);
        live.delete(key);
        set((s) => {
          const { [key]: _u, ...unfinished } = s.unfinished;
          return { unfinished };
        });
        transfer?.cancel();
        // Each attempt has its own file name, so the kept copy's file is not this one.
        if (get().kept[key]?.name !== u.name) downloader.remove(u.name);
        persist();
      },

      removeDay(date) {
        for (const kind of KINDS) get().remove(date, kind);
      },

      async suspend() {
        // Everything on its way, including one still asking SGPC. Marked before pausing, so
        // a quick return to the app (before the pause has finished) still carries them on.
        const keys = Object.keys(get().unfinished).filter(
          (key) => get().unfinished[key]!.state === "loading",
        );
        for (const key of keys) suspended.add(key);
        await Promise.all(keys.map(pause));
      },

      async wake() {
        await Promise.all(pausing.values());
        const keys = [...suspended];
        suspended.clear();
        await Promise.all(
          keys.map((key) => {
            const u = get().unfinished[key];
            return u ? get().resume(u.date, u.kind) : Promise.resolve();
          }),
        );
      },
    };
  });
}

export type DownloadsStore = ReturnType<typeof createDownloads>;

/**
 * The Last-Modified to check a track's timings against when it plays from the phone: the
 * one kept with the file. Undefined when the URL isn't a kept file (ask SGPC instead).
 */
export function keptLastModified(
  kept: Record<string, Kept>,
  url: string,
  uriOf: (name: string) => string,
): string | null | undefined {
  for (const k of Object.values(kept)) if (uriOf(k.name) === url) return k.lastModified;
  return undefined;
}
