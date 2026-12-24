import { type KathaPlace, parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  createPlayerStore,
  isIdle,
  type AudioDriver,
  type NowPlayingInfo,
  type PlayerDeps,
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
/** What the phone would hold: the places kept, and the days whose Hukamnama was heard. */
let places: Record<string, KathaPlace>;
let heard: string[];
let picture: string | null;

const flush = () => new Promise((r) => setTimeout(r, 0));

const newStore = (deps: Partial<PlayerDeps> = {}) =>
  createPlayerStore({
    driver: fake.driver,
    listened: {
      place: (date) => places[date] ?? null,
      keep: (place) => (places[place.date] = place),
      drop: (date) => delete places[date],
      heard: (date) => heard.push(date),
    },
    lastModifiedOf: async (url) => headers[url] ?? null,
    urlOf: (track) => track.url,
    describe: (track, verse) => ({
      title: verse === null ? `Hukamnama ${track.day.date}` : track.day.verses[verse]!.gurmukhi,
      artist: track.kind,
    }),
    pictureOf: async () => picture,
    ...deps,
  });

const playingAt = (position: number, duration = 3623) =>
  store.getState().onStatus({ position, duration, playing: true });

beforeEach(() => {
  fake = fakeDriver();
  headers = { ...SAME_FILE };
  places = {};
  heard = [];
  picture = null;
  store = newStore();
});

afterEach(() => vi.useRealTimers());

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
    const slow = newStore({
      lastModifiedOf: (url) =>
        url === recitation.url ? new Promise((r) => (answer = r)) : Promise.resolve(null),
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

describe("carrying a Katha on", () => {
  const FILE = SAME_FILE[katha.url]!;
  const place = { date: day.date, at: 1502, duration: 3623, lastModified: FILE };

  it("starts where it was left, unless a time is asked for", async () => {
    places[day.date] = place;
    store.getState().open(katha);
    expect(fake.calls).toEqual([`load ${katha.url} @1502`, "play"]);
    expect(store.getState()).toMatchObject({ position: 1502, carriedOn: 1502 });
    await flush();
    expect(store.getState().carriedOn).toBe(1502);

    store = newStore();
    store.getState().open(katha, { startAt: 1220 });
    expect(store.getState()).toMatchObject({ position: 1220, carriedOn: null });
    // The Hukamnama is always read from the top.
    store.getState().open(recitation);
    expect(store.getState()).toMatchObject({ position: 0, carriedOn: null });
  });

  it("carries on where it is when the one playing is opened again", async () => {
    places[day.date] = place;
    store.getState().open(katha, { startAt: 200 });
    await flush();
    playingAt(210);
    fake.calls.length = 0;
    store.getState().open(katha);
    expect(fake.calls).toEqual(["play"]);
    expect(store.getState().position).toBe(210);
  });

  it("keeps the place every 5 seconds, and when it stops", async () => {
    store.getState().open(katha);
    await flush();
    playingAt(100);
    expect(places[day.date]).toEqual({ ...place, at: 100 });
    playingAt(104);
    expect(places[day.date]!.at).toBe(100);
    playingAt(105);
    expect(places[day.date]!.at).toBe(105);
    playingAt(107);
    store.getState().pause();
    expect(places[day.date]!.at).toBe(107);

    // Paused by something else: a call, the lock screen.
    store.getState().play();
    playingAt(108);
    store.getState().onStatus({ position: 109, duration: 3623, playing: false });
    expect(store.getState().playing).toBe(false);
    expect(places[day.date]!.at).toBe(109);

    // Another recording takes its place.
    store.getState().play();
    playingAt(111);
    store.getState().open(recitation);
    expect(places[day.date]!.at).toBe(111);
  });

  it("keeps no place for a Katha a link only pointed at", async () => {
    store.getState().open(katha, { startAt: 1220, play: false });
    await flush();
    store.getState().onStatus({ position: 1220, duration: 3623, playing: false });
    store.getState().open(recitation);
    expect(places).toEqual({});

    // Nor does a link into the one already listened to move its place.
    store.getState().open(katha);
    playingAt(700);
    store.getState().pause();
    store.getState().open(katha, { startAt: 1220, play: false });
    store.getState().open(recitation);
    expect(places[day.date]!.at).toBe(700);
  });

  it("starts from the top when SGPC has put up another file", async () => {
    places[day.date] = { ...place, lastModified: "Tue, 01 Dec 2026 02:00:00 GMT" };
    store.getState().open(katha);
    await flush();
    expect(fake.calls.at(-1)).toBe("seek 0");
    expect(store.getState()).toMatchObject({ position: 0, carriedOn: null });
    expect(places).toEqual({});
  });

  it("checks the place when SGPC answers only later, and by then may leave it", async () => {
    const other = "Tue, 01 Dec 2026 09:00:00 GMT";
    const openOffline = async () => {
      const answers = [Promise.reject(new Error("offline")), Promise.resolve(other)];
      places[day.date] = place;
      store = newStore({ lastModifiedOf: () => answers.shift()! });
      store.getState().open(katha);
      await flush();
    };
    await openOffline();
    playingAt(1504);
    store.getState().update(katha);
    await flush();
    expect(fake.calls.at(-1)).toBe("seek 0");
    expect(places).toEqual({});

    // Listened to for a while already: it isn't sent back, and its place is in the new file.
    await openOffline();
    playingAt(1600);
    store.getState().update(katha);
    await flush();
    expect(store.getState().position).toBe(1600);
    expect(places[day.date]).toEqual({ ...place, at: 1600, lastModified: other });
  });

  it("carries on past the length the day still has of a shorter file", () => {
    places[day.date] = place;
    store.getState().open({ ...katha, audio: { ...katha.audio, durationSec: 1200 } });
    expect(fake.calls).toEqual([`load ${katha.url} @1502`, "play"]);
    expect(store.getState().position).toBe(1502);
  });

  it("starts over when asked, and forgets the place", async () => {
    places[day.date] = place;
    store.getState().open(katha);
    await flush();
    playingAt(1504);
    store.getState().startOver();
    expect(fake.calls.at(-1)).toBe("seek 0");
    expect(store.getState()).toMatchObject({ position: 0, carriedOn: null, playing: true });
    expect(places).toEqual({});
  });

  it("notes the Hukamnama as heard once 30 seconds of it have played", async () => {
    store.getState().open(recitation);
    await flush();
    playingAt(29, 417);
    expect(heard).toEqual([]);
    playingAt(34, 417);
    expect(heard).toEqual([day.date]);
    expect(places).toEqual({});
  });
});

describe("a recording that won't play", () => {
  beforeEach(() => vi.useFakeTimers());

  it("says so after 15 seconds of nothing, and goes on loading what a slow connection has begun", () => {
    store.getState().open(katha, { startAt: 1220 });
    expect(store.getState()).toMatchObject({ playing: true, starting: true });
    // Loaded but not heard: still starting, and still asked to play.
    store.getState().onStatus({ position: 1220, duration: 3623, playing: false });
    expect(store.getState()).toMatchObject({ playing: true, starting: true });
    vi.advanceTimersByTime(15_000);
    expect(store.getState()).toMatchObject({ playing: false, starting: false, failed: true });
    expect(fake.calls.at(-1)).toBe("pause");

    fake.calls.length = 0;
    store.getState().toggle();
    expect(fake.calls).toEqual(["play"]);
    expect(store.getState()).toMatchObject({ playing: true, starting: true, failed: false });

    // Nothing again: the connection may be dead, so from the same place, afresh.
    vi.advanceTimersByTime(15_000);
    expect(store.getState().failed).toBe(true);
    fake.calls.length = 0;
    store.getState().toggle();
    expect(fake.calls).toEqual([`load ${katha.url} @1220`, "play"]);
    playingAt(1220.1);
    vi.advanceTimersByTime(15_000);
    expect(store.getState()).toMatchObject({ playing: true, starting: false, failed: false });
  });

  it("goes on starting until the clock moves, though iOS says it's playing before that", () => {
    store.getState().open(katha);
    playingAt(0);
    expect(store.getState()).toMatchObject({ playing: true, starting: true });
    playingAt(0.1);
    expect(store.getState()).toMatchObject({ playing: true, starting: false });

    // Nothing after the first bytes: said, as when there are none.
    store.getState().open(recitation);
    playingAt(0, 417);
    vi.advanceTimersByTime(15_000);
    expect(store.getState()).toMatchObject({ playing: false, failed: true });
  });

  it("tries again after an error from the phone, if it was downloaded since, and lights its lines", async () => {
    vi.useRealTimers();
    const onPhone = "file:///cache/hukamnama.mp3";
    let url = recitation.url;
    let online = false;
    store = newStore({
      urlOf: () => url,
      lastModifiedOf: async (from) => {
        if (from !== onPhone && !online) throw new Error("offline");
        return SAME_FILE[recitation.url]!;
      },
    });
    store.getState().open(recitation, { startAt: 20 });
    await flush();
    store.getState().onError();
    expect(store.getState()).toMatchObject({ failed: true, trusted: false });

    online = true;
    fake.calls.length = 0;
    store.getState().toggle();
    expect(fake.calls).toEqual([`load ${recitation.url} @20`, "play"]);
    await flush();
    expect(store.getState()).toMatchObject({ trusted: true, verse: 0 });

    online = false;
    url = onPhone;
    store.getState().onError();
    fake.calls.length = 0;
    store.getState().toggle();
    expect(fake.calls).toEqual([`load ${onPhone} @20`, "play"]);
    await flush();
    expect(store.getState()).toMatchObject({ trusted: true, track: { url: onPhone } });
  });

  it("says so at once when the player reports an error, and stops when paused", () => {
    store.getState().open(recitation);
    store.getState().onError();
    expect(store.getState()).toMatchObject({ playing: false, failed: true });

    store.getState().open(katha);
    expect(store.getState().failed).toBe(false);
    store.getState().pause();
    vi.advanceTimersByTime(15_000);
    expect(store.getState()).toMatchObject({ playing: false, starting: false, failed: false });
  });

  it("plays again from the top at the end, rather than seem not to load", () => {
    store.getState().open(recitation);
    playingAt(416, 417);
    store.getState().onStatus({ position: 417, duration: 417, playing: false });
    store.getState().toggle();
    expect(fake.calls.slice(-2)).toEqual(["seek 0", "play"]);
  });

  it("plays from the top when it was left at its end without being heard", () => {
    store.getState().open(recitation, { startAt: 9999, play: false });
    store.getState().onStatus({ position: 326, duration: 326, playing: false });
    store.getState().play();
    expect(fake.calls.slice(-2)).toEqual(["seek 0", "play"]);
  });

  it("goes to the moment asked for, past the length the day still has of a shorter file", () => {
    const short = { ...katha, audio: { ...katha.audio, durationSec: 1200 } };
    store.getState().open(short, { startAt: 1500 });
    expect(fake.calls).toEqual([`load ${katha.url} @1500`, "play"]);
  });
});

it("has nothing to go on with again once the Hukamnama is heard to its end, not when paused", () => {
  expect(isIdle(store.getState())).toBe(true);
  store.getState().open(recitation);
  playingAt(200, 417);
  store.getState().pause();
  expect(isIdle(store.getState())).toBe(false);
  store.getState().play();
  playingAt(416, 417);
  expect(isIdle(store.getState())).toBe(false);
  store.getState().onStatus({ position: 417, duration: 417, playing: false });
  expect(isIdle(store.getState())).toBe(true);
});

it("gives the lock screen the day's picture with every title, once the phone has it", async () => {
  picture = "file:///cache/now-playing.png";
  store.getState().open(recitation);
  await flush();
  expect(fake.announced.at(-1)?.artworkUrl).toBe(picture);
  playingAt(20, 417);
  expect(fake.announced.at(-1)).toMatchObject({
    title: day.verses[0]!.gurmukhi,
    artworkUrl: picture,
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
