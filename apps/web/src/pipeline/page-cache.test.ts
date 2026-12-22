import { describe, expect, it } from "vite-plus/test";

import {
  buildIdOf,
  type CacheKv,
  GRACE_MS,
  HOST_PREFIX,
  isStalePage,
  MAX_AGE_MS,
  PAGE_PREFIX,
  prunePageCache,
} from "./page-cache.ts";

const LIVE = "e2980698-7b65-43ab-a644-e865dd67e42f";
const OLD = "d5462f20-a6f0-4849-b9c8-f1ae1dff2ea4";
const NOW = Date.parse("2026-12-21T15:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

const page = (id: string, path: string) => `${PAGE_PREFIX}${id}/hukamnama.app/${path}`;
const meta = (writtenMsAgo: number) => ({ s: 200, c: NOW - writtenMsAgo, t: 86400, p: 3 });

/** An in-memory KV that lists in key order, `pageSize` keys at a time, and counts calls. */
function memoryKv(entries: [string, unknown][], pageSize = 1000) {
  const store = new Map(entries);
  const calls = { list: 0, delete: 0 };
  const kv: CacheKv = {
    async list({ prefix, cursor, limit = 1000 }) {
      calls.list++;
      const names = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? names.findIndex((n) => n > cursor) : 0;
      const slice = start < 0 ? [] : names.slice(start, start + Math.min(limit, pageSize));
      const last = slice.at(-1);
      const done = start < 0 || start + slice.length >= names.length;
      return {
        keys: slice.map((name) => ({ name, metadata: store.get(name) })),
        list_complete: done,
        cursor: done ? undefined : last,
      };
    },
    async delete(key) {
      calls.delete++;
      store.delete(key);
    },
  };
  return { kv, store, calls };
}

describe("buildIdOf", () => {
  it("reads the id after the prefix", () => {
    expect(buildIdOf(page(LIVE, "2003-12-10"), PAGE_PREFIX)).toBe(LIVE);
    expect(buildIdOf(`${HOST_PREFIX}${OLD}/hukamnama.app`, HOST_PREFIX)).toBe(OLD);
  });
  it("is null for other keys", () => {
    expect(buildIdOf("something/else", PAGE_PREFIX)).toBeNull();
    expect(buildIdOf(PAGE_PREFIX, PAGE_PREFIX)).toBeNull();
  });
});

describe("isStalePage", () => {
  it("drops another build's page written over an hour ago, or with no write time", () => {
    expect(isStalePage(page(OLD, "2003-12-10"), meta(GRACE_MS + 1), LIVE, NOW)).toBe(true);
    expect(isStalePage(page(OLD, "2003-12-10"), undefined, LIVE, NOW)).toBe(true);
  });
  it("keeps another build's page written in the last hour: a deploy may have landed mid-run", () => {
    expect(isStalePage(page(OLD, "2003-12-10"), meta(0), LIVE, NOW)).toBe(false);
    expect(isStalePage(page(OLD, "2003-12-10"), meta(GRACE_MS), LIVE, NOW)).toBe(false);
  });
  it("keeps this build's page written within two days", () => {
    expect(isStalePage(page(LIVE, "2003-12-10"), meta(MAX_AGE_MS - 1), LIVE, NOW)).toBe(false);
  });
  it("drops this build's page not rewritten for over two days", () => {
    expect(isStalePage(page(LIVE, "2003-12-10"), meta(MAX_AGE_MS + 1), LIVE, NOW)).toBe(true);
  });
  it("keeps this build's page with no write time", () => {
    expect(isStalePage(page(LIVE, "2003-12-10"), undefined, LIVE, NOW)).toBe(false);
    expect(isStalePage(page(LIVE, "2003-12-10"), { c: "soon" }, LIVE, NOW)).toBe(false);
  });
  it("never touches keys that aren't pages", () => {
    expect(isStalePage("timings/2026-12-01/katha.json", undefined, LIVE, NOW)).toBe(false);
  });
});

describe("prunePageCache", () => {
  it("deletes old builds' pages and host lists, old pages of this build, nothing else", async () => {
    const { kv, store } = memoryKv([
      [page(LIVE, "2003-12-10"), meta(DAY)],
      [page(LIVE, "2004-12-02"), meta(3 * DAY)],
      [page(OLD, "2003-12-10"), meta(DAY)],
      [page(OLD, "2002-12-09"), meta(3 * DAY)],
      [`${HOST_PREFIX}${LIVE}/hukamnama.app`, undefined],
      [`${HOST_PREFIX}${OLD}/hukamnama.app`, undefined],
      [`${HOST_PREFIX}${OLD}/www.hukamnama.app`, undefined],
    ]);
    expect(await prunePageCache(kv, LIVE, NOW)).toEqual({ deleted: 5, complete: true });
    expect([...store.keys()].sort()).toEqual([
      page(LIVE, "2003-12-10"),
      `${HOST_PREFIX}${LIVE}/hukamnama.app`,
    ]);
  });

  it("keeps a newer build's fresh pages and host list when a deploy lands mid-run", async () => {
    const NEW = "8750ac49-54f7-4ccd-9ac1-c39c9c1f6f76";
    const { kv, store } = memoryKv([
      [page(LIVE, "2003-12-10"), meta(DAY)],
      [page(NEW, "2003-12-10"), meta(60_000)],
      [`${HOST_PREFIX}${LIVE}/hukamnama.app`, undefined],
      [`${HOST_PREFIX}${NEW}/hukamnama.app`, undefined],
    ]);
    expect(await prunePageCache(kv, LIVE, NOW)).toEqual({ deleted: 0, complete: true });
    expect(store.size).toBe(4);
  });

  it("keeps an old build's host list while any of its pages are left", async () => {
    const { kv, store } = memoryKv([
      [page(OLD, "2003-12-10"), meta(DAY)],
      [page(OLD, "2004-01-01"), meta(60_000)],
      [`${HOST_PREFIX}${OLD}/hukamnama.app`, undefined],
    ]);
    expect(await prunePageCache(kv, LIVE, NOW)).toEqual({ deleted: 1, complete: true });
    expect([...store.keys()].sort()).toEqual([
      page(OLD, "2004-01-01"),
      `${HOST_PREFIX}${OLD}/hukamnama.app`,
    ]);
  });

  it("walks every list page", async () => {
    const entries: [string, unknown][] = Array.from({ length: 25 }, (_, i) => [
      page(OLD, `2003-01-${String(i + 1).padStart(2, "0")}`),
      meta(DAY),
    ]);
    const { kv, store } = memoryKv(entries, 10);
    expect(await prunePageCache(kv, LIVE, NOW)).toEqual({ deleted: 25, complete: true });
    expect(store.size).toBe(0);
  });

  it("stops at the budget and finishes on later runs", async () => {
    const entries: [string, unknown][] = Array.from({ length: 30 }, (_, i) => [
      page(OLD, `2003-01-${String(i + 1).padStart(2, "0")}`),
      meta(DAY),
    ]);
    const { kv, store, calls } = memoryKv(entries);
    const first = await prunePageCache(kv, LIVE, NOW, 10);
    expect(first.complete).toBe(false);
    expect(calls.list + calls.delete).toBeLessThanOrEqual(10);
    let runs = 1;
    while (!(await prunePageCache(kv, LIVE, NOW, 10)).complete) runs++;
    expect(store.size).toBe(0);
    expect(runs).toBeLessThan(10);
  });

  it("does nothing to a cache with nothing stale", async () => {
    const { kv, calls } = memoryKv([[page(LIVE, "2003-12-10"), meta(DAY)]]);
    expect(await prunePageCache(kv, LIVE, NOW)).toEqual({ deleted: 0, complete: true });
    expect(calls.delete).toBe(0);
  });
});
