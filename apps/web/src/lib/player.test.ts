import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { Day } from "@dh/core";

import type { Track } from "./player.ts";

/** The browser's <audio>, as far as the player uses it: loading resets it, events come later. */
class FakeAudio extends EventTarget {
  loads: string[] = [];
  paused = true;
  currentTime = 0;
  duration = Number.NaN;
  #refuse: ((why: Error) => void) | undefined;

  set src(url: string) {
    this.loads.push(url);
    this.#stop("AbortError");
    this.currentTime = 0;
    this.duration = Number.NaN;
  }
  play() {
    this.paused = false;
    return new Promise<void>((_, reject) => (this.#refuse = reject));
  }
  pause() {
    if (this.paused) return;
    this.#stop("AbortError");
    queueMicrotask(() => this.dispatchEvent(new Event("pause")));
  }
  removeAttribute() {}
  load() {
    this.src = "";
  }
  #stop(why: string) {
    this.paused = true;
    this.#refuse?.(new Error(why));
    this.#refuse = undefined;
  }

  // What the network and the listener's ears do.
  loaded(duration: number) {
    this.duration = duration;
    this.dispatchEvent(new Event("loadedmetadata"));
  }
  audible() {
    this.#refuse = undefined;
    this.dispatchEvent(new Event("playing"));
  }
  broken() {
    this.dispatchEvent(new Event("error"));
  }
}

const MORNING = "Wed, 23 Dec 2026 03:43:17 GMT";
const HOUR = 3600;

const track = (kind: Track["kind"], more: Partial<Track> = {}): Track => ({
  date: "2026-12-23",
  day: {} as Day,
  kind,
  url: `https://sgpc.test/${kind}.mp3`,
  lastModified: MORNING,
  title: kind,
  verses: [],
  ...more,
});

let el: FakeAudio;
let stored: Map<string, string>;
let mod: typeof import("./player.ts");
const player = () => mod.player;
const state = () => mod.getPlayerState();

/** Play it from wherever it starts to `to`, as the clock would. */
async function listenTo(to: number, duration = HOUR) {
  if (Number.isNaN(el.duration)) el.loaded(duration);
  el.audible();
  el.currentTime = to;
  await vi.advanceTimersByTimeAsync(100);
}

beforeEach(async () => {
  vi.useFakeTimers();
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
  });
  vi.stubGlobal("Audio", function () {
    return (el = new FakeAudio());
  });
  vi.resetModules();
  mod = await import("./player.ts");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("where a recording starts", () => {
  it("cues a link's minute, once the file can be moved", () => {
    player().open(track("recitation"), { at: 90, play: false });
    expect(state().position).toBe(90);
    expect(el.currentTime).toBe(0);
    el.loaded(260);
    expect(el.currentTime).toBe(90);
    expect(state()).toMatchObject({ position: 90, duration: 260, playing: false });
  });

  it("doesn't give a link's minute to a recording opened before it loaded", () => {
    player().open(track("recitation"), { at: 90, play: false });
    player().open(track("katha"));
    el.loaded(HOUR);
    expect(el.currentTime).toBe(0);
  });

  it("starts where the listener moved it while it was loading", () => {
    player().open(track("katha"));
    player().seek(600);
    el.loaded(HOUR);
    expect(el.currentTime).toBe(600);
  });

  it("stays where it is when its timings arrive", async () => {
    player().open(track("katha"));
    await listenTo(700);
    player().open(track("katha", { chapters: [{ start: 690, verse: 2 }] }), { play: false });
    expect(el.loads).toHaveLength(1);
    expect(state()).toMatchObject({ position: 700, playing: true });
    expect(mod.litVerse(state(), "2026-12-23")).toBe(2);
  });
});

describe("a Katha's place", () => {
  it("carries on from where it was left, and says so", async () => {
    player().open(track("katha"));
    await listenTo(1502);
    player().pause();
    await vi.advanceTimersByTimeAsync(0);
    player().open(track("recitation"));
    expect(state()).toMatchObject({ position: 0, carriedOn: null });

    player().open(track("katha"));
    expect(state()).toMatchObject({ position: 1502, duration: HOUR, carriedOn: 1502 });
    el.loaded(HOUR);
    expect(el.currentTime).toBe(1502);
  });

  it("is kept as it plays, and when another recording takes over", async () => {
    player().open(track("katha"));
    await listenTo(1500);
    expect(stored.get("dh:katha-places")).toContain('"at":1500');
    el.currentTime = 1503;
    await vi.advanceTimersByTimeAsync(100);
    expect(stored.get("dh:katha-places")).toContain('"at":1500');
    player().open(track("recitation"));
    expect(stored.get("dh:katha-places")).toContain('"at":1503');
  });

  it("goes once the Katha is finished, or started over", async () => {
    player().open(track("katha"));
    await listenTo(1502);
    player().startOver();
    expect(el.currentTime).toBe(0);
    player().close();
    player().open(track("katha"));
    expect(state().carriedOn).toBeNull();

    await listenTo(HOUR);
    player().close();
    player().open(track("katha"));
    expect(state().position).toBe(0);
  });

  it("isn't kept for one a link cued and nobody played", async () => {
    player().open(track("katha"), { at: 2000, play: false });
    el.loaded(HOUR);
    player().open(track("recitation"));
    player().open(track("katha"));
    expect(state().position).toBe(0);

    // Nor does a link into the one already listened to move its place.
    await listenTo(700);
    player().pause();
    await vi.advanceTimersByTimeAsync(0);
    player().open(track("katha"), { at: 2000, play: false });
    player().open(track("recitation"));
    player().open(track("katha"));
    expect(state().position).toBe(700);
  });

  it("means nothing in another upload of the file", async () => {
    player().open(track("katha"));
    await listenTo(1502);
    player().close();
    player().open(track("katha", { lastModified: "Wed, 23 Dec 2026 09:00:00 GMT" }));
    expect(state()).toMatchObject({ position: 0, carriedOn: null });
  });

  it("gives way to a line the listener chose", async () => {
    player().open(track("katha"));
    await listenTo(1502);
    player().close();
    player().open(track("katha"), { at: 120 });
    expect(state()).toMatchObject({ position: 120, carriedOn: null });
  });
});

describe("a recording that won't load", () => {
  it("says so after 15 seconds of nothing, and goes on loading what a slow connection has begun", async () => {
    player().open(track("katha"), { at: 1502 });
    expect(state()).toMatchObject({ starting: true, failed: false });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(state()).toMatchObject({ starting: false, failed: true, playing: false });
    expect(el.paused).toBe(true);

    player().play();
    expect(el.loads).toHaveLength(1);
    expect(state()).toMatchObject({ starting: true, failed: false, position: 1502 });

    // Nothing again: the connection may be dead, so from the same place, afresh.
    await vi.advanceTimersByTimeAsync(15_000);
    expect(state().failed).toBe(true);
    player().play();
    expect(el.loads).toHaveLength(2);
    expect(state()).toMatchObject({ starting: true, failed: false, position: 1502 });
    el.loaded(HOUR);
    expect(el.currentTime).toBe(1502);
    el.audible();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(state()).toMatchObject({ starting: false, failed: false, playing: true });
  });

  it("says so at once when the browser does, and loads it afresh", async () => {
    player().open(track("recitation"));
    el.broken();
    await vi.advanceTimersByTimeAsync(0);
    expect(state()).toMatchObject({ starting: false, failed: true, playing: false });
    player().play();
    expect(el.loads).toHaveLength(2);
  });

  it("doesn't say so of one the listener paused while it loaded", async () => {
    player().open(track("recitation"));
    player().pause();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(state()).toMatchObject({ starting: false, failed: false, playing: false });
  });

  it("keeps waiting for the next one when a play is cut short by it", async () => {
    player().open(track("recitation"));
    player().open(track("katha"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(state()).toMatchObject({ starting: true, failed: false });
  });
});
