import { afterEach, expect, it, vi } from "vite-plus/test";

import { createDays, FIXTURE_DAYS } from "./days.ts";

function memoryCache() {
  const map = new Map<string, string>();
  return { map, get: (k: string) => map.get(k), set: (k: string, v: string) => void map.set(k, v) };
}

afterEach(() => vi.useRealTimers());

const dec01 = FIXTURE_DAYS.find((d) => d.date === "2026-12-01")!;

it("starts from the fixtures, newest as today, when there's no server", async () => {
  const store = createDays({
    fetch,
    origin: () => undefined,
    cache: memoryCache(),
    inFront: () => true,
  });
  expect(store.getState().today).toBe("2026-12-02");
  expect(store.getState().days["2026-12-02"]?.audio.katha?.chapters?.length).toBeGreaterThan(5);
  await store.getState().load("2025-12-01");
  expect(store.getState().days["2025-12-01"]).toBeUndefined();
});

it("fetches a day, keeps it on the phone, and moves today forward", async () => {
  const cache = memoryCache();
  const asked: string[] = [];
  const served = { ...dec01, date: "2026-12-03" };
  const fake = (async (url: string) => {
    asked.push(url);
    return Response.json(served);
  }) as typeof fetch;
  const store = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache,
    inFront: () => true,
  });
  await store.getState().load("today");
  expect(asked).toEqual(["https://x.test/api/days/today"]);
  expect(store.getState().today).toBe("2026-12-03");
  expect(cache.map.has("dh:day:2026-12-03")).toBe(true);

  // A fresh start opens on the cached day, before any network.
  const offline = createDays({ fetch: fake, origin: () => undefined, cache, inFront: () => true });
  expect(offline.getState().today).toBe("2026-12-03");
});

it("marks a date BaniDB has nothing for, and keeps what's held when offline", async () => {
  const notFound = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
  const store = createDays({
    fetch: notFound,
    origin: () => "https://x.test",
    cache: memoryCache(),
    inFront: () => true,
  });
  await store.getState().load("2003-02-30");
  expect(store.getState().status["2003-02-30"]).toBe("missing");

  // A past day that failed says so, isn't asked for by itself, and loads when asked again.
  const { asked, fake } = flaky(1, dropped);
  const past = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache: memoryCache(),
    inFront: () => true,
  });
  await past.getState().load("2026-12-03");
  expect(past.getState()).toMatchObject({ status: { "2026-12-03": "error" }, todayFailed: false });
  expect(asked).toHaveLength(1);
  await past.getState().load("2026-12-03");
  expect(past.getState().days["2026-12-03"]).toBeDefined();
  expect(past.getState().status).toEqual({});

  const down = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  const store2 = createDays({
    fetch: down,
    origin: () => "https://x.test",
    cache: memoryCache(),
    inFront: () => true,
  });
  await store2.getState().load("today");
  expect(store2.getState().status.today).toBe("error");
  expect(store2.getState().today).toBe("2026-12-02");
});

it("ensure takes a day held on the phone as it is, and fetches only one it hasn't", async () => {
  const cache = memoryCache();
  cache.set("dh:day:2025-12-01", JSON.stringify({ ...dec01, date: "2025-12-01" }));
  const asked: string[] = [];
  const fake = (async (url: string) => {
    asked.push(url);
    return Response.json({ ...dec01, date: "2024-12-01" });
  }) as typeof fetch;
  const store = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache,
    inFront: () => true,
  });
  await store.getState().ensure("2025-12-01");
  expect(asked).toEqual([]);
  expect(store.getState().days["2025-12-01"]).toBeDefined();
  await store.getState().ensure("2024-12-01");
  expect(asked).toEqual(["https://x.test/api/days/2024-12-01"]);
  expect(store.getState().days["2024-12-01"]).toBeDefined();
});

it("a fresh load skips the HTTP cache, and asks again after a load already on its way", async () => {
  const asked: { url: string; cache?: RequestCache }[] = [];
  let release!: () => void;
  const first = new Promise<void>((r) => (release = r));
  let katha = false;
  const fake = (async (url: string, init?: RequestInit) => {
    asked.push({ url, cache: init?.cache });
    if (asked.length === 1) await first;
    return Response.json({
      ...dec01,
      date: "2026-12-03",
      audio: katha ? dec01.audio : { recitation: dec01.audio.recitation },
    });
  }) as typeof fetch;
  const store = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache: memoryCache(),
    inFront: () => true,
  });
  const before = store.getState().load("today");
  // The Katha lands on the server while the first request is out; its alert arrives.
  katha = true;
  const alert = store.getState().load("today", { fresh: true });
  release();
  await Promise.all([before, alert]);
  expect(asked.map((a) => a.cache)).toEqual([undefined, "no-store"]);
  expect(store.getState().days["2026-12-03"]?.audio.katha).toBeDefined();
});

it("keeps the held day's object when the server sends it unchanged, and takes a change", async () => {
  const cache = memoryCache();
  let served = { ...dec01, date: "2026-12-03" };
  const fake = (async () => Response.json(served)) as unknown as typeof fetch;
  const store = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache,
    inFront: () => true,
  });
  await store.getState().load("2026-12-03");
  const first = store.getState().days["2026-12-03"];
  cache.map.clear();

  await store.getState().load("2026-12-03", { fresh: true });
  expect(store.getState().days["2026-12-03"]).toBe(first);
  expect(cache.map.has("dh:day:2026-12-03")).toBe(false);

  served = { ...served, audio: {} };
  await store.getState().load("2026-12-03", { fresh: true });
  expect(store.getState().days["2026-12-03"]).not.toBe(first);
  expect(store.getState().days["2026-12-03"]?.audio).toEqual({});
});

/** A server that fails the first `failures` requests, then has 3 Dec. */
function flaky(failures: number, fail: (init?: RequestInit) => Promise<Response>) {
  const asked: number[] = [];
  const start = Date.now();
  const fake = ((_: string, init?: RequestInit) => {
    asked.push((Date.now() - start) / 1000);
    return asked.length <= failures
      ? fail(init)
      : Promise.resolve(Response.json({ ...dec01, date: "2026-12-03" }));
  }) as typeof fetch;
  return { asked, fake };
}
const dropped = () => Promise.reject(new Error("The network connection was lost"));
const stuck = (init?: RequestInit) =>
  new Promise<Response>((_, reject) =>
    init!.signal!.addEventListener("abort", () => reject(new Error("aborted"))),
  );

it("asks for today again by itself after a failure, less and less often, until it comes", async () => {
  vi.useFakeTimers();
  const { asked, fake } = flaky(7, dropped);
  const store = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache: memoryCache(),
    inFront: () => true,
  });
  await store.getState().load("today");
  expect(store.getState().todayFailed).toBe(true);
  await vi.advanceTimersByTimeAsync(3600_000);
  expect(asked).toEqual([0, 2, 7, 22, 52, 112, 172, 232]);
  expect(store.getState()).toMatchObject({ today: "2026-12-03", todayFailed: false, status: {} });
});

it("takes no day at all for today as a failure, and asks again", async () => {
  vi.useFakeTimers();
  const { asked, fake } = flaky(1, () => Promise.resolve(new Response(null, { status: 404 })));
  const store = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache: memoryCache(),
    inFront: () => true,
  });
  await store.getState().load("today");
  await vi.advanceTimersByTimeAsync(3600_000);
  expect(asked).toEqual([0, 2]);
  expect(store.getState()).toMatchObject({ today: "2026-12-03", todayFailed: false });
});

it("gets today when the app comes back while a request from before is stuck", async () => {
  vi.useFakeTimers();
  const { asked, fake } = flaky(1, stuck);
  const store = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache: memoryCache(),
    inFront: () => true,
  });
  void store.getState().load("today");
  await vi.advanceTimersByTimeAsync(5_000);
  void store.getState().load("today");
  await vi.advanceTimersByTimeAsync(3600_000);
  expect(asked).toEqual([0, 17]);
  expect(store.getState().today).toBe("2026-12-03");
});

it("doesn't retry behind other apps, nor twice when coming back asks first", async () => {
  vi.useFakeTimers();
  let front = false;
  const { asked, fake } = flaky(2, dropped);
  const store = createDays({
    fetch: fake,
    origin: () => "https://x.test",
    cache: memoryCache(),
    inFront: () => front,
  });
  await store.getState().load("today");
  await vi.advanceTimersByTimeAsync(600_000);
  expect(asked).toEqual([0]);
  // In front again: Today, the mini player and the others all ask, for one request.
  front = true;
  await Promise.all([store.getState().load("today"), store.getState().load("today")]);
  expect(asked).toEqual([0, 600]);
  // Asked again before the retry is due: it takes the retry's place.
  await vi.advanceTimersByTimeAsync(1_000);
  await store.getState().load("today");
  await vi.advanceTimersByTimeAsync(3600_000);
  expect(asked).toEqual([0, 600, 601]);
});
