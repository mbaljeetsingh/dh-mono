import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { beforeEach, describe, expect, it } from "vite-plus/test";

import {
  createPlayerStore,
  type AudioDriver,
  type NowPlayingInfo,
  type PlayerStore,
  type Track,
} from "./player-store.ts";

const day = parseDay(fixture);
const recitation: Track = {
  day,
  kind: "recitation",
  audio: day.audio.recitation!,
  url: day.audio.recitation!.url,
};
const katha: Track = { day, kind: "katha", audio: day.audio.katha!, url: day.audio.katha!.url };

const SAME_FILE: Record<string, string> = {
  [recitation.url]: "Tue, 01 Dec 2026 00:33:57 GMT",
  [katha.url]: "Tue, 01 Dec 2026 03:56:59 GMT",
};

function fakeDriver() {
  const calls: string[] = [];
  const announced: NowPlayingInfo[] = [];
  const driver: AudioDriver = {
    load: (url, startAt) => calls.push(`load ${url} @${startAt}`),
    play: () => calls.push("play"),
    pause: () => calls.push("pause"),
    seek: (t) => calls.push(`seek ${t}`),
    announce: (info) => announced.push(info),
  };
  return { driver, calls, announced };
}

let fake: ReturnType<typeof fakeDriver>;
let headers: Record<string, string | null>;
let store: PlayerStore;

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  fake = fakeDriver();
  headers = { ...SAME_FILE };
  store = createPlayerStore({
    driver: fake.driver,
    lastModifiedOf: async (url) => headers[url] ?? null,
    describe: (track, verse) => ({
      title: verse === null ? `Hukamnama ${track.day.date}` : track.day.verses[verse]!.gurmukhi,
      artist: track.kind,
    }),
  });
});

describe("opening a track", () => {
  it("loads, plays, and lights nothing until the file is checked", async () => {
    store.getState().open(recitation, { startAt: 20 });
    expect(fake.calls).toEqual([`load ${recitation.url} @20`, "play"]);
    expect(store.getState().verse).toBeNull();
    await flush();
    expect(store.getState().trusted).toBe(true);
    expect(store.getState().verse).toBe(0);
  });

  it("never lights lines when the file at the URL has moved on", async () => {
    headers[recitation.url] = "Wed, 02 Dec 2026 00:23:48 GMT";
    store.getState().open(recitation);
    await flush();
    store.getState().onStatus({ position: 20, duration: 417, playing: true });
    expect(store.getState().trusted).toBe(false);
    expect(store.getState().verse).toBeNull();
  });

  it("re-opening the same track seeks rather than reloading", () => {
    store.getState().open(recitation);
    fake.calls.length = 0;
    store.getState().open(recitation, { startAt: 124 });
    expect(fake.calls).toEqual(["seek 124", "play"]);
  });

  it("takes timings that arrived since the same track was opened", async () => {
    const { lines: _lines, ...untimed } = recitation.audio;
    store.getState().open({ ...recitation, audio: untimed });
    await flush();
    store.getState().onStatus({ position: 20, duration: 417, playing: true });
    expect(store.getState().verse).toBeNull();

    // The Day was refreshed with the aligner's timings; the reader taps a line.
    store.getState().open(recitation, { startAt: 20 });
    expect(store.getState().trusted).toBe(true);
    expect(store.getState().verse).toBe(0);
  });

  it("takes timings that arrive while it plays, where it is, without a seek", async () => {
    const { lines: _lines, ...untimed } = recitation.audio;
    store.getState().open({ ...recitation, audio: untimed });
    await flush();
    store.getState().onStatus({ position: 20, duration: 417, playing: true });
    const calls = fake.calls.length;

    store.getState().update(recitation);
    expect(store.getState()).toMatchObject({
      trusted: true,
      verse: 0,
      position: 20,
      playing: true,
    });
    expect(fake.calls.slice(calls)).toEqual([]);

    // Another recording's day changes nothing.
    store.getState().update({ ...katha });
    expect(store.getState().track?.kind).toBe("recitation");
  });

  it("checks the file again when timings arrive after a failed check", async () => {
    const { lines: _lines, ...untimed } = recitation.audio;
    headers[recitation.url] = null;
    store.getState().open({ ...recitation, audio: untimed });
    await flush();
    expect(store.getState().lastModified).toBeNull();

    headers[recitation.url] = SAME_FILE[recitation.url]!;
    store.getState().update(recitation);
    await flush();
    expect(store.getState().trusted).toBe(true);
  });

  it("ignores a late answer for a track that was replaced", async () => {
    let answer!: (v: string) => void;
    const slow = createPlayerStore({
      driver: fake.driver,
      lastModifiedOf: (url) =>
        url === recitation.url ? new Promise((r) => (answer = r)) : Promise.resolve(null),
      describe: () => ({ title: "", artist: "" }),
    });
    slow.getState().open(recitation);
    slow.getState().open(katha);
    answer(SAME_FILE[recitation.url]!);
    await flush();
    expect(slow.getState().track?.kind).toBe("katha");
    expect(slow.getState().trusted).toBe(false);
  });
});

describe("following the recitation", () => {
  beforeEach(async () => {
    store.getState().open(recitation);
    await flush();
    fake.announced.length = 0;
  });

  it("lights the verse at the position, by time", () => {
    store.getState().onStatus({ position: 85, duration: 417, playing: true });
    // 80–90 is the second reading of verse 1.
    expect(store.getState().verse).toBe(1);
    // In the pause after a line, that line stays lit (the web's rule); before the first, none.
    store.getState().onStatus({ position: 57, duration: 417, playing: true });
    expect(store.getState().verse).toBe(2);
    store.getState().onStatus({ position: 5, duration: 417, playing: true });
    expect(store.getState().verse).toBeNull();
  });

  it("retitles the lock screen only when the line changes", () => {
    for (const position of [18, 18.1, 18.2, 27.9]) {
      store.getState().onStatus({ position, duration: 417, playing: true });
    }
    expect(fake.announced.map((a) => a.title)).toEqual([day.verses[0]!.gurmukhi]);
    // The pause after it keeps the line, so no retitle; going back before the first does.
    store.getState().onStatus({ position: 30, duration: 417, playing: true });
    expect(fake.announced).toHaveLength(1);
    store.getState().onStatus({ position: 5, duration: 417, playing: true });
    expect(fake.announced.at(-1)?.title).toBe("Hukamnama 2026-12-01");
  });

  it("moves the lit line at once on a seek", () => {
    store.getState().seek(125);
    expect(fake.calls.at(-1)).toBe("seek 125");
    expect(store.getState().verse).toBe(5);
  });

  it("clamps seeks to the recording", () => {
    store.getState().seek(-5);
    expect(store.getState().position).toBe(0);
    store.getState().seek(10_000);
    expect(store.getState().position).toBe(417);
  });
});

describe("following the Katha", () => {
  it("lights the chapter and the verse it explains", async () => {
    store.getState().open(katha);
    await flush();
    store.getState().onStatus({ position: 20, duration: 3623, playing: true });
    expect(store.getState().chapter).toBe(1);
    expect(store.getState().verse).toBe(1);
  });
});

it("toggles between play and pause", () => {
  store.getState().toggle();
  expect(fake.calls).toEqual([]); // nothing loaded
  store.getState().open(recitation, { play: false });
  store.getState().toggle();
  expect(store.getState().playing).toBe(true);
  store.getState().toggle();
  expect(fake.calls.slice(-2)).toEqual(["play", "pause"]);
});
