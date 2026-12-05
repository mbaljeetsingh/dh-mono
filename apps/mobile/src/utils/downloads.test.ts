import { beforeEach, describe, expect, it } from "vite-plus/test";

import {
  createDownloads,
  dayUsage,
  downloadKey,
  fileName,
  formatBytes,
  keptLastModified,
  PART,
  viewOf,
  type Downloader,
  type DownloadsStore,
} from "./downloads.ts";

const DATE = "2026-12-05";
const URL_R = "https://hs.sgpc.net/hukamnamaaudio/SGPCNET051226.mp3";
const URL_K = "https://hs.sgpc.net/kathaaudio/katha051226.mp3";
const LM = "Sat, 05 Dec 2026 03:46:09 GMT";

/** A transfer the test finishes, fails or watches being paused. */
function fakeTransfer() {
  let settle!: (complete: boolean) => void;
  let fail!: (error: Error) => void;
  const done = new Promise<boolean>((res, rej) => {
    settle = res;
    fail = rej;
  });
  const t = {
    done,
    paused: false,
    cancelled: false,
    pause: async () => {
      t.paused = true;
      settle(false);
      return "resume-data";
    },
    cancel: () => {
      t.cancelled = true;
      fail(new Error("cancelled"));
    },
    finish: () => settle(true),
    fail: () => fail(new Error("no signal")),
  };
  return t;
}

let files: Set<string>;
let heads: Record<
  string,
  { ok: boolean; lastModified: string | null; bytes: number | null } | null
>;
let transfers: {
  url: string;
  resume?: string;
  t: ReturnType<typeof fakeTransfer>;
  progress: (w: number, total: number) => void;
}[];
let stored: string | undefined;
let saved: Set<string>;

function fakeDownloader(): Downloader {
  return {
    head: async (url) => (url in heads ? heads[url]! : null),
    start: (url, name, onProgress, resume) => {
      const t = fakeTransfer();
      files.add(name + PART);
      transfers.push({ url, resume, t, progress: onProgress });
      return t;
    },
    finish: (name) => {
      files.delete(name + PART);
      files.add(name);
    },
    exists: (name) => files.has(name),
    remove: (name) => {
      files.delete(name);
      files.delete(name + PART);
    },
    list: () => [...files],
  };
}

/** Plain names by default, so tests can name the file; `stamped` gives each download its own. */
const make = (stamped = false) => {
  let n = 0;
  return createDownloads({
    downloader: fakeDownloader(),
    storage: { get: () => stored, set: (v) => (stored = v) },
    savedDates: () => saved,
    newName: stamped
      ? (date, kind) => fileName(date, kind, String(n++))
      : (date, kind) => fileName(date, kind),
  });
};

const flush = () => new Promise((r) => setTimeout(r, 0));
let store: DownloadsStore;

beforeEach(() => {
  files = new Set();
  heads = {
    [URL_R]: { ok: true, lastModified: "Sat, 05 Dec 2026 01:35:35 GMT", bytes: 5_469_414 },
    [URL_K]: { ok: true, lastModified: LM, bytes: 36_160_000 },
  };
  transfers = [];
  stored = undefined;
  saved = new Set([DATE]);
  store = make();
});

describe("downloading a recording", () => {
  it("asks SGPC for the file's date, shows progress, and keeps the file with it", async () => {
    const pending = store.getState().download(DATE, "katha", URL_K);
    expect(viewOf(store.getState(), DATE, "katha")).toEqual({ state: "loading", fraction: 0 });
    await flush();
    transfers[0]!.progress(14_464_000, 36_160_000);
    expect(viewOf(store.getState(), DATE, "katha")).toEqual({ state: "loading", fraction: 0.4 });
    transfers[0]!.t.finish();
    await pending;
    expect(viewOf(store.getState(), DATE, "katha")).toEqual({ state: "kept", bytes: 36_160_000 });
    expect(store.getState().kept[downloadKey(DATE, "katha")]!.lastModified).toBe(LM);
    expect(files).toEqual(new Set([fileName(DATE, "katha")]));
    // The Hukamnama is its own choice.
    expect(viewOf(store.getState(), DATE, "recitation")).toEqual({ state: "none" });
  });

  it("works out progress from SGPC's size when the download doesn't give one", async () => {
    void store.getState().download(DATE, "recitation", URL_R);
    await flush();
    transfers[0]!.progress(2_734_707, -1);
    expect(viewOf(store.getState(), DATE, "recitation")).toMatchObject({ fraction: 0.5 });
  });

  it("only for a saved day", async () => {
    await store.getState().download("2026-12-04", "katha", URL_K);
    expect(transfers).toHaveLength(0);
  });

  it("keeps nothing when SGPC hasn't got the file, and stops when SGPC can't be reached", async () => {
    heads[URL_K] = { ok: false, lastModified: null, bytes: null };
    await store.getState().download(DATE, "katha", URL_K);
    expect(viewOf(store.getState(), DATE, "katha")).toEqual({ state: "none" });
    heads[URL_K] = null;
    await store.getState().download(DATE, "katha", URL_K);
    expect(viewOf(store.getState(), DATE, "katha")).toMatchObject({ state: "stopped" });
    expect(transfers).toHaveLength(0);
  });
});

describe("stopping and carrying on", () => {
  it("a stopped download carries on from where it was", async () => {
    const first = store.getState().download(DATE, "katha", URL_K);
    await flush();
    transfers[0]!.progress(14_464_000, 36_160_000);
    await store.getState().stop(DATE, "katha");
    await first;
    expect(viewOf(store.getState(), DATE, "katha")).toEqual({ state: "stopped", fraction: 0.4 });
    const again = store.getState().resume(DATE, "katha");
    expect(transfers[1]!.resume).toBe("resume-data");
    transfers[1]!.t.finish();
    await again;
    expect(viewOf(store.getState(), DATE, "katha").state).toBe("kept");
  });

  it("a failed download waits for ↻, which starts it again", async () => {
    const first = store.getState().download(DATE, "katha", URL_K);
    await flush();
    transfers[0]!.t.fail();
    await first;
    expect(viewOf(store.getState(), DATE, "katha").state).toBe("stopped");
    void store.getState().resume(DATE, "katha");
    await flush();
    expect(transfers[1]!.resume).toBeUndefined();
  });

  it("pauses while the app is away and carries on when it's back", async () => {
    void store.getState().download(DATE, "katha", URL_K);
    await flush();
    await store.getState().suspend();
    expect(transfers[0]!.t.paused).toBe(true);
    void store.getState().wake();
    await flush();
    expect(transfers[1]!.resume).toBe("resume-data");
  });
});

describe("removing", () => {
  it("one recording, and the other stays", async () => {
    for (const [kind, url] of [
      ["recitation", URL_R],
      ["katha", URL_K],
    ] as const) {
      const p = store.getState().download(DATE, kind, url);
      await flush();
      transfers.at(-1)!.t.finish();
      await p;
    }
    store.getState().remove(DATE, "katha");
    expect(viewOf(store.getState(), DATE, "katha")).toEqual({ state: "none" });
    expect(viewOf(store.getState(), DATE, "recitation").state).toBe("kept");
    expect(files).toEqual(new Set([fileName(DATE, "recitation")]));
    expect(dayUsage(store.getState(), DATE)).toEqual({ bytes: 5_469_414, any: true });
  });

  it("a whole day, cancelling what's on its way", async () => {
    const p = store.getState().download(DATE, "katha", URL_K);
    await flush();
    store.getState().removeDay(DATE);
    await p;
    expect(transfers[0]!.t.cancelled).toBe(true);
    expect(dayUsage(store.getState(), DATE)).toEqual({ bytes: 0, any: false });
    expect(files.size).toBe(0);
  });

  it("a download that lands after its day was un-saved isn't kept", async () => {
    const p = store.getState().download(DATE, "katha", URL_K);
    await flush();
    saved = new Set();
    transfers[0]!.t.finish();
    await p;
    expect(viewOf(store.getState(), DATE, "katha")).toEqual({ state: "none" });
    expect(files.size).toBe(0);
  });
});

describe("what the review found", () => {
  it("a tap on the ring while SGPC is still being asked stops it there", async () => {
    const slow = fakeDownloader();
    let answer!: () => void;
    const asked = fakeDownloader();
    slow.head = (url) => new Promise((r) => (answer = () => r(asked.head(url))));
    store = createDownloads({
      downloader: slow,
      storage: { get: () => stored, set: (v) => (stored = v) },
      savedDates: () => saved,
    });
    const p = store.getState().download(DATE, "katha", URL_K);
    await store.getState().stop(DATE, "katha");
    expect(viewOf(store.getState(), DATE, "katha").state).toBe("stopped");
    answer();
    await p;
    expect(transfers).toHaveLength(0);
    expect(viewOf(store.getState(), DATE, "katha").state).toBe("stopped");
  });

  it("a download that can't start stops, ready for ↻, rather than spinning", async () => {
    const broken = fakeDownloader();
    broken.start = () => {
      throw new Error("bad resume data");
    };
    store = createDownloads({
      downloader: broken,
      storage: { get: () => stored, set: (v) => (stored = v) },
      savedDates: () => saved,
    });
    await store.getState().download(DATE, "katha", URL_K);
    expect(viewOf(store.getState(), DATE, "katha").state).toBe("stopped");
  });

  it("back in the app before the pause finished: it still carries on", async () => {
    void store.getState().download(DATE, "katha", URL_K);
    await flush();
    let release!: () => void;
    transfers[0]!.t.pause = () =>
      new Promise((r) => {
        transfers[0]!.t.paused = true;
        release = () => r("resume-data");
      });
    const away = store.getState().suspend();
    // wake() runs the download to its end, so it isn't awaited here.
    void store.getState().wake();
    release();
    await away;
    await flush();
    await flush();
    expect(transfers[1]?.resume).toBe("resume-data");
    expect(viewOf(store.getState(), DATE, "katha").state).toBe("loading");
  });

  it("a copy of an earlier upload of the file isn't the recording: ↓ again, and downloads afresh", async () => {
    const p = store.getState().download(DATE, "katha", URL_K);
    await flush();
    transfers[0]!.t.finish();
    await p;
    const newer = "Sat, 19 Dec 2026 03:46:09 GMT";
    expect(viewOf(store.getState(), DATE, "katha", { url: URL_K, lastModified: LM }).state).toBe(
      "kept",
    );
    expect(viewOf(store.getState(), DATE, "katha", { url: URL_K, lastModified: newer })).toEqual({
      state: "none",
    });
    heads[URL_K] = { ok: true, lastModified: newer, bytes: 36_000_000 };
    const again = store.getState().download(DATE, "katha", URL_K, newer);
    await flush();
    transfers[1]!.t.finish();
    await again;
    expect(store.getState().kept[downloadKey(DATE, "katha")]!.lastModified).toBe(newer);
  });
});

describe("deleting a stopped download", () => {
  it("throws away the part file, and keeps a copy of an earlier upload", async () => {
    store = make(true);
    const p = store.getState().download(DATE, "katha", URL_K);
    await flush();
    transfers[0]!.t.finish();
    await p;
    const kept = store.getState().kept[downloadKey(DATE, "katha")]!;
    const newer = "Sat, 19 Dec 2026 03:46:09 GMT";
    heads[URL_K] = { ok: true, lastModified: newer, bytes: 36_000_000 };
    const again = store.getState().download(DATE, "katha", URL_K, newer);
    await flush();
    transfers[1]!.progress(14_400_000, 36_000_000);
    await store.getState().stop(DATE, "katha");
    await again;
    const part = store.getState().unfinished[downloadKey(DATE, "katha")]!;
    store.getState().discard(DATE, "katha");
    expect(store.getState().unfinished).toEqual({});
    expect(store.getState().kept[downloadKey(DATE, "katha")]).toEqual(kept);
    expect(files.has(kept.name)).toBe(true);
    expect([...files].some((f) => f.startsWith(part.name))).toBe(false);
  });
});

describe("downloads that overlap", () => {
  it("a stop while SGPC is asked, then ↻: one transfer, and its file is the one kept", async () => {
    store = make(true);
    const first = store.getState().download(DATE, "katha", URL_K);
    // The fake's head answers at once; stop before it's read.
    await store.getState().stop(DATE, "katha");
    void store.getState().resume(DATE, "katha");
    await first;
    await flush();
    expect(transfers).toHaveLength(1);
    transfers[0]!.t.finish();
    await flush();
    const kept = store.getState().kept[downloadKey(DATE, "katha")]!;
    expect(files.has(kept.name)).toBe(true);
  });

  it("a copy newer than the Day knows (SGPC uploaded again) is kept, not downloaded again", async () => {
    const newer = "Sat, 19 Dec 2026 03:46:09 GMT";
    heads[URL_K] = { ok: true, lastModified: newer, bytes: 36_000_000 };
    const p = store.getState().download(DATE, "katha", URL_K, LM);
    await flush();
    transfers[0]!.t.finish();
    await p;
    expect(viewOf(store.getState(), DATE, "katha", { url: URL_K, lastModified: LM }).state).toBe(
      "kept",
    );
    await store.getState().download(DATE, "katha", URL_K, LM);
    expect(transfers).toHaveLength(1);
  });

  it("a fresh copy doesn't delete the one the player may be reading", async () => {
    store = make(true);
    const p = store.getState().download(DATE, "katha", URL_K);
    await flush();
    transfers[0]!.t.finish();
    await p;
    const old = store.getState().kept[downloadKey(DATE, "katha")]!.name;
    const newer = "Sat, 19 Dec 2026 03:46:09 GMT";
    heads[URL_K] = { ok: true, lastModified: newer, bytes: 36_000_000 };
    const again = store.getState().download(DATE, "katha", URL_K, newer);
    await flush();
    expect(files.has(old)).toBe(true);
    transfers[1]!.t.finish();
    await again;
    const now = store.getState().kept[downloadKey(DATE, "katha")]!;
    expect(now.name).not.toBe(old);
    expect(files.has(old)).toBe(true); // left for the next launch to tidy
    expect(files.has(now.name)).toBe(true);
  });

  it("un-save, save again and ↓: the cancelled download can't stop the new one", async () => {
    store = make(true);
    const p = store.getState().download(DATE, "katha", URL_K);
    await flush();
    const cancelled = transfers[0]!;
    store.getState().removeDay(DATE);
    const again = store.getState().download(DATE, "katha", URL_K);
    await flush();
    await p; // the cancelled transfer settles after the new one started
    expect(cancelled.t.cancelled).toBe(true);
    expect(viewOf(store.getState(), DATE, "katha").state).toBe("loading");
    transfers[1]!.t.finish();
    await again;
    expect(viewOf(store.getState(), DATE, "katha").state).toBe("kept");
  });
});

describe("opening the app again", () => {
  it("squares what was stored with what's on the phone", async () => {
    const p = store.getState().download(DATE, "katha", URL_K);
    await flush();
    transfers[0]!.t.finish();
    await p;
    void store.getState().download(DATE, "recitation", URL_R);
    await flush();
    files.add("2026-11-01-katha.mp3"); // a stray, from a day no longer saved

    // Relaunched: the download that was running was cut off.
    const after = make();
    expect(viewOf(after.getState(), DATE, "katha").state).toBe("kept");
    expect(viewOf(after.getState(), DATE, "recitation").state).toBe("stopped");
    expect(files.has("2026-11-01-katha.mp3")).toBe(false);

    // The phone cleared the cache: back to ↓.
    files.delete(fileName(DATE, "katha"));
    expect(viewOf(make().getState(), DATE, "katha")).toEqual({ state: "none" });

    // The day was un-saved while the app was closed: its recordings go.
    saved = new Set();
    const unsaved = make();
    expect(dayUsage(unsaved.getState(), DATE).any).toBe(false);
    expect(files.size).toBe(0);
  });
});

it("starts empty, never crashing, on a stored list it can't trust or a folder it can't read", () => {
  stored = JSON.stringify({
    kept: { a: { date: "2026-12-05", kind: "katha", url: URL_K }, b: null, c: "x" },
    unfinished: { d: { date: "05/12/2026", kind: "katha", url: URL_K } },
  });
  files.add(fileName(DATE, "katha"));
  expect(make().getState().kept).toEqual({});
  stored = "{not json";
  expect(make().getState().kept).toEqual({});
  const broken = createDownloads({
    downloader: {
      ...fakeDownloader(),
      list: () => {
        throw new Error("no folder");
      },
    },
    storage: { get: () => undefined, set: () => {} },
    savedDates: () => saved,
  });
  expect(broken.getState().unfinished).toEqual({});
});

it("finds the Last-Modified kept with a file, so lines light offline", async () => {
  const p = store.getState().download(DATE, "katha", URL_K);
  await flush();
  transfers[0]!.t.finish();
  await p;
  const uriOf = (name: string) => `file:///cache/recordings/${name}`;
  const { kept } = store.getState();
  expect(keptLastModified(kept, uriOf(fileName(DATE, "katha")), uriOf)).toBe(LM);
  expect(keptLastModified(kept, URL_K, uriOf)).toBeUndefined();
});

it("writes sizes as people read them", () => {
  expect(formatBytes(5_469_414)).toBe("5.5 MB");
  expect(formatBytes(36_160_000)).toBe("36 MB");
  expect(formatBytes(2_000_000)).toBe("2 MB");
  expect(formatBytes(400_000)).toBe("400 KB");
});
