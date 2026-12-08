import { expect, it } from "vite-plus/test";

import { createDays, FIXTURE_DAYS } from "./days.ts";

function memoryCache() {
  const map = new Map<string, string>();
  return { map, get: (k: string) => map.get(k), set: (k: string, v: string) => void map.set(k, v) };
}

const dec01 = FIXTURE_DAYS.find((d) => d.date === "2026-12-01")!;

it("starts from the fixtures, newest as today, when there's no server", async () => {
  const store = createDays({ fetch, origin: () => undefined, cache: memoryCache() });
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
  const store = createDays({ fetch: fake, origin: () => "https://x.test", cache });
  await store.getState().load("today");
  expect(asked).toEqual(["https://x.test/api/days/today"]);
  expect(store.getState().today).toBe("2026-12-03");
  expect(cache.map.has("dh:day:2026-12-03")).toBe(true);

  // A fresh start opens on the cached day, before any network.
  const offline = createDays({ fetch: fake, origin: () => undefined, cache });
  expect(offline.getState().today).toBe("2026-12-03");
});

it("marks a date BaniDB has nothing for, and keeps what's held when offline", async () => {
  const notFound = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
  const store = createDays({
    fetch: notFound,
    origin: () => "https://x.test",
    cache: memoryCache(),
  });
  await store.getState().load("2003-02-30");
  expect(store.getState().status["2003-02-30"]).toBe("missing");

  const down = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  const store2 = createDays({ fetch: down, origin: () => "https://x.test", cache: memoryCache() });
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
  const store = createDays({ fetch: fake, origin: () => "https://x.test", cache });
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
  const store = createDays({ fetch: fake, origin: () => "https://x.test", cache: memoryCache() });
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
  const store = createDays({ fetch: fake, origin: () => "https://x.test", cache });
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
