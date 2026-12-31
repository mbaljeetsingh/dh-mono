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

  it("starts from the top when the place is past the end of the file", () => {
    player().open(track("recitation"), { at: 250, play: false });
    el.loaded(200);
    expect(el.currentTime).toBe(0);
    expect(state().position).toBe(0);
  });

  it("stays where the listener is when a line's place is past the end of the file", async () => {
    player().open(track("katha"));
    await listenTo(1502, 1800);
    player().open(track("katha"), { at: 2400 });
    expect(state()).toMatchObject({ position: 1502, playing: true });
    expect(stored.get("dh:katha-places")).toContain('"at":1502');
    // Any other line's still goes there.
    player().open(track("katha"), { at: 900 });
    expect(el.currentTime).toBe(900);
  });

  it("stays closed, for a link, once the listener has closed it", () => {
    expect(state().closed).toBe(false);
    player().open(track("recitation"));
    player().close();
    expect(state()).toMatchObject({ track: null, closed: true });
    player().open(track("katha"));
    expect(state().closed).toBe(false);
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

describe("a recording SGPC wouldn't tell the server about", () => {
  const unproven = {
    url: "https://sgpc.test/katha.mp3",
    durationSec: HOUR,
    chapters: [{ start: 690, verse: 2 }],
  };
  const lit = () => mod.litVerse(state(), "2026-12-23");

  it("lights its lines once it has loaded, as long as the timed one", async () => {
    player().open(track("katha", { unproven }), { at: 695 });
    expect(lit()).toBeNull();
    el.loaded(HOUR + 0.2);
    expect(lit()).toBe(2);
    // Opened again, as from a line's button: still lit, and not loaded afresh.
    player().open(track("katha", { unproven }), { at: 700 });
    expect(lit()).toBe(2);
    expect(el.loads).toHaveLength(1);
  });

  it("lights a recitation's lines as it does a Katha's", () => {
    const lines = [{ verse: 5, start: 40, end: 52 }];
    const recitation = { url: "https://sgpc.test/recitation.mp3", durationSec: 260, lines };
    player().open(track("recitation", { unproven: recitation }), { at: 45, play: false });
    expect(lit()).toBeNull();
    el.loaded(260.4);
    expect(lit()).toBe(5);
  });

  it("still lights when it's opened again before it has loaded", () => {
    player().open(track("katha", { unproven }), { at: 100 });
    player().open(track("katha", { unproven }), { at: 695 });
    el.loaded(HOUR);
    expect(el.currentTime).toBe(695);
    expect(lit()).toBe(2);
  });

  it("keeps the Katha's place once its lines are lit", async () => {
    player().open(track("katha", { unproven }));
    await listenTo(1502);
    expect(lit()).toBe(2);
    player().close();
    player().open(track("katha", { unproven }));
    expect(state().position).toBe(1502);
  });

  it("plays on, unlit, when it's another file", async () => {
    player().open(track("katha", { unproven }));
    await listenTo(700, HOUR + 20);
    expect(state()).toMatchObject({ playing: true, position: 700 });
    expect(lit()).toBeNull();
    // No longer in question, so the page can say there's no read-along.
    expect(state().track?.unproven).toBeUndefined();
  });

  it("goes by the file's own length, not the one kept with a Katha's place", async () => {
    player().open(track("katha"));
    await listenTo(700);
    player().close();
    player().open(track("katha", { unproven }));
    expect(state()).toMatchObject({ position: 700, duration: HOUR });
    player().open(track("katha", { unproven }));
    expect(lit()).toBeNull();
    el.loaded(HOUR + 20);
    expect(lit()).toBeNull();
  });

  it("lights at once when its timings arrive while it plays", async () => {
    player().open(track("katha", { unproven: { url: unproven.url } }));
    await listenTo(700);
    expect(lit()).toBeNull();
    player().open(track("katha", { unproven }), { play: false });
    expect(lit()).toBe(2);
    expect(state()).toMatchObject({ playing: true, position: 700 });
    expect(el.loads).toHaveLength(1);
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

  it("is kept while SGPC won't say which file it is, until it does", async () => {
    player().open(track("katha", { lastModified: null }));
    await listenTo(1502);
    player().close();
    player().open(track("katha", { lastModified: null }));
    expect(state()).toMatchObject({ position: 1502, carriedOn: 1502 });
    player().close();
    player().open(track("katha"));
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

  it("says nothing of one a link has only cued, until it's asked to play", () => {
    player().open(track("recitation"), { at: 90, play: false });
    el.broken();
    expect(state().failed).toBe(false);
    player().play();
    expect(el.loads).toHaveLength(2);
    expect(state()).toMatchObject({ starting: true, position: 90 });
    el.broken();
    expect(state().failed).toBe(true);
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
