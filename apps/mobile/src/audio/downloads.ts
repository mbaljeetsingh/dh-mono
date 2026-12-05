/**
 * The native half of downloads: expo-file-system behind the store's `Downloader`, and the
 * one store instance, created outside every screen so a download carries on as tabs change.
 *
 * The folder is the app's cache, as Apple asks of files that can be fetched again: they
 * aren't backed up to iCloud, and the phone may clear them when it runs short of space.
 * The store squares its list with the folder at launch, so a cleared file shows ↓ again.
 *
 * Downloads run in the app (a foreground session), and pause when it goes to the
 * background, so they carry on from where they were when it comes back; a download the
 * phone cut off with no chance to pause starts again on ↻.
 */
import type { Audio } from "@dh/core";
import { Directory, DownloadTask, File, Paths } from "expo-file-system";
import { AppState } from "react-native";

import {
  createDownloads,
  downloadKey,
  DOWNLOADS_KEY,
  isCurrent,
  keptLastModified,
  PART,
  type Downloader,
} from "@/utils/downloads";
import type { TrackKind } from "@/utils/player-store";
import { parseSaved, SAVED_KEY } from "@/utils/saved";
import { mmkv } from "@/utils/storage";

function folder(): Directory {
  const dir = new Directory(Paths.cache, "recordings");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const fileIn = (name: string) => new File(folder(), name);

/** Where a kept recording is now; asked each time, since the folder's path can change. */
export function uriOf(name: string): string {
  return fileIn(name).uri;
}

const downloader: Downloader = {
  async head(url) {
    try {
      const res = await fetch(url, { method: "HEAD" });
      const length = Number(res.headers.get("content-length"));
      return {
        ok: res.ok,
        lastModified: res.headers.get("last-modified"),
        bytes: Number.isFinite(length) && length > 0 ? length : null,
      };
    } catch {
      return null;
    }
  },
  start(url, name, onProgress, resume) {
    const options = {
      sessionType: "foreground" as const,
      // Number(): iOS builds before expo-file-system 58.0.15 sent these as bigint.
      onProgress: ({ bytesWritten, totalBytes }: { bytesWritten: number; totalBytes: number }) =>
        onProgress(Number(bytesWritten), Number(totalBytes)),
    };
    let task: DownloadTask;
    let running: Promise<File | null>;
    if (resume) {
      task = DownloadTask.fromSavable(JSON.parse(resume), options);
      running = task.resumeAsync();
    } else {
      // A part file left from a download that failed would make this one throw.
      const part = fileIn(name + PART);
      if (part.exists) part.delete();
      task = File.createDownloadTask(url, part, options);
      running = task.downloadAsync();
    }
    return {
      done: running.then((file) => file !== null),
      async pause() {
        try {
          await task.pauseAsync();
          return JSON.stringify(task.savable());
        } catch {
          // Not paused: stop it outright, so a fresh start on ↻ doesn't share its part file.
          try {
            task.cancel();
          } catch {
            // Already finished or gone.
          }
          return undefined;
        }
      },
      cancel: () => task.cancel(),
    };
  },
  finish(name) {
    const target = fileIn(name);
    if (target.exists) target.delete();
    fileIn(name + PART).moveSync(target);
  },
  exists: (name) => fileIn(name).exists,
  remove(name) {
    for (const n of [name, name + PART]) {
      try {
        const file = fileIn(n);
        if (file.exists) file.delete();
      } catch {
        // Already gone, or held open: the next launch tidies it.
      }
    }
  },
  list: () =>
    folder()
      .list()
      .map((entry) => entry.name),
};

export const downloadsStore = createDownloads({
  downloader,
  storage: { get: () => mmkv.getString(DOWNLOADS_KEY), set: (v) => mmkv.set(DOWNLOADS_KEY, v) },
  savedDates: () =>
    new Set(
      parseSaved(mmkv.getString(SAVED_KEY)).flatMap((i) =>
        i.kind === "day" && i.date ? [i.date] : [],
      ),
    ),
});

// The first-time "Tap ↓" tip is gone (↓ shows on every day now): drop its flag.
mmkv.remove("dh:download-tip-seen");
// Now Playing's Line/Shabad choice, gone with the Shabad view.
mmkv.remove("dh:now-playing-mode");

AppState.addEventListener("change", (state) => {
  if (state === "background") void downloadsStore.getState().suspend();
  else if (state === "active") void downloadsStore.getState().wake();
});

/**
 * The local file for a day's recording: kept, still the recording at SGPC (not an earlier
 * upload of it), and still on the phone. A file the phone cleared while the app was open is
 * forgotten, so the recording streams and ↓ shows again.
 */
export function keptUri(date: string, kind: TrackKind, audio: Audio): string | null {
  const key = downloadKey(date, kind);
  const kept = downloadsStore.getState().kept[key];
  if (!kept || !isCurrent(kept, audio.url, audio.lastModified)) return null;
  if (!downloader.exists(kept.name)) {
    // Not now: this may run while a screen renders.
    setTimeout(() => downloadsStore.getState().remove(date, kind), 0);
    return null;
  }
  return uriOf(kept.name);
}

/** The Last-Modified kept with a local file; undefined for any other URL. */
export function localLastModified(url: string): string | null | undefined {
  if (!url.startsWith("file:")) return undefined;
  return keptLastModified(downloadsStore.getState().kept, url, uriOf);
}

export const isLocal = (url: string) => url.startsWith("file:");
