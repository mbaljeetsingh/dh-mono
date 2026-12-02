import { type Day, parseDay } from "@dh/core";
import banidb from "@dh/core/fixtures/banidb-2026-12-01.json";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  amritsarDate,
  BANIDB_TODAY,
  type DayStore,
  dayKey,
  KATHA_URL,
  pollHukamnama,
  RECITATION_URL,
  TODAY_KEY,
} from "./poll-hukamnama.ts";

const DATE = "2026-12-01";
// 6:01 AM in Amritsar on the day.
const NOW = new Date("2026-12-01T00:31:00Z");
// HTTP dates, as SGPC sends them. Both fall on 1 Dec in Amritsar.
const RECITATION_MODIFIED = "Tue, 01 Dec 2026 00:33:57 GMT";
const KATHA_MODIFIED = "Tue, 01 Dec 2026 03:57:05 GMT";
// Yesterday's file, still at the URL before SGPC uploads today's.
const YESTERDAY_MODIFIED = "Mon, 30 Nov 2026 00:40:00 GMT";

type Heads = { recitation?: string | null | Error; katha?: string | null | Error };

function fakeFetch(heads: Heads = {}, banidbStatus = 200) {
  const { recitation = RECITATION_MODIFIED, katha = KATHA_MODIFIED } = heads;
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === BANIDB_TODAY) return Response.json(banidb, { status: banidbStatus });
    const header = url === RECITATION_URL ? recitation : url === KATHA_URL ? katha : undefined;
    if (header === undefined) throw new Error(`unexpected fetch ${url}`);
    expect(init?.method).toBe("HEAD");
    if (header instanceof Error) throw header;
    return new Response(null, { headers: header ? { "last-modified": header } : {} });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

function memoryStore(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const put = vi.fn(async (key: string, json: string) => {
    files.set(key, json);
  });
  const store: DayStore = { get: async (key) => files.get(key) ?? null, put };
  const read = (key: string): Day => parseDay(JSON.parse(files.get(key)!));
  return { store, put, files, read };
}

describe("pollHukamnama", () => {
  it("writes the day and today.json on first sight, with both recordings", async () => {
    const { store, read } = memoryStore();
    const result = await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });

    expect(result).toEqual({ date: DATE, wrote: [dayKey(DATE), TODAY_KEY] });
    const day = read(dayKey(DATE));
    expect(day.shabad.ang).toBe(623);
    expect(day.publishedAt).toBe(NOW.toISOString());
    expect(day.audio.recitation).toEqual({
      url: RECITATION_URL,
      lastModified: "2026-12-01T00:33:57.000Z",
    });
    expect(day.audio.katha?.lastModified).toBe("2026-12-01T03:57:05.000Z");
    expect(read(TODAY_KEY)).toEqual(day);
  });

  it("skips both writes when nothing changed, keeping the first publishedAt", async () => {
    const { store, put } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
    put.mockClear();

    const later = new Date("2026-12-01T00:45:00Z");
    const result = await pollHukamnama({ fetch: fakeFetch(), store, now: later });

    expect(result.wrote).toEqual([]);
    expect(put).not.toHaveBeenCalled();
  });

  it("leaves out a recording whose file is still another day's", async () => {
    const { store, read } = memoryStore();
    await pollHukamnama({
      fetch: fakeFetch({ recitation: YESTERDAY_MODIFIED, katha: YESTERDAY_MODIFIED }),
      store,
      now: NOW,
    });
    expect(read(dayKey(DATE)).audio).toEqual({});
  });

  it("adds a recording when SGPC uploads it later in the morning", async () => {
    const { store, read } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch({ katha: YESTERDAY_MODIFIED }), store, now: NOW });
    expect(read(dayKey(DATE)).audio.katha).toBeUndefined();

    const result = await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
    expect(result.wrote).toEqual([dayKey(DATE), TODAY_KEY]);
    expect(read(dayKey(DATE)).audio.katha?.url).toBe(KATHA_URL);
  });

  it("keeps the aligner's timings while the file is unchanged, and drops them when it is replaced", async () => {
    const { store, files, read } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
    const aligned = read(dayKey(DATE));
    aligned.audio.recitation = {
      ...aligned.audio.recitation!,
      durationSec: 417,
      lines: [{ verse: 0, start: 1, end: 4 }],
    };
    files.set(dayKey(DATE), JSON.stringify(aligned));

    expect((await pollHukamnama({ fetch: fakeFetch(), store, now: NOW })).wrote).not.toContain(
      dayKey(DATE),
    );
    expect(read(dayKey(DATE)).audio.recitation?.lines).toHaveLength(1);

    // SGPC re-uploads the recitation the same morning: the old timings no longer fit it.
    await pollHukamnama({
      fetch: fakeFetch({ recitation: "Tue, 01 Dec 2026 01:10:00 GMT" }),
      store,
      now: NOW,
    });
    expect(read(dayKey(DATE)).audio.recitation).toEqual({
      url: RECITATION_URL,
      lastModified: "2026-12-01T01:10:00.000Z",
    });
  });

  it("still writes the text when SGPC cannot be reached", async () => {
    const { store, read } = memoryStore();
    const result = await pollHukamnama({
      fetch: fakeFetch({ recitation: new Error("ECONNRESET"), katha: null }),
      store,
      now: NOW,
    });
    expect(result.wrote).toContain(dayKey(DATE));
    expect(read(dayKey(DATE)).audio).toEqual({});
  });

  it("does not stamp publishedAt when BaniDB still serves yesterday's Hukamnama", async () => {
    const { store, read } = memoryStore();
    // 3:30 AM on 2 Dec in Amritsar; BaniDB has not moved on from 1 Dec yet.
    await pollHukamnama({ fetch: fakeFetch(), store, now: new Date("2026-12-01T22:00:00Z") });
    expect(read(dayKey(DATE)).publishedAt).toBeUndefined();
  });

  it("never moves today.json back to an older day", async () => {
    const { store, files } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
    const newer = JSON.parse(files.get(TODAY_KEY)!) as Day;
    newer.date = "2026-12-02";
    files.set(TODAY_KEY, JSON.stringify(newer));

    const result = await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
    expect(result.wrote).not.toContain(TODAY_KEY);
    expect(JSON.parse(files.get(TODAY_KEY)!).date).toBe("2026-12-02");
  });

  it("fails loudly when BaniDB fails, writing nothing", async () => {
    const { store, put } = memoryStore();
    await expect(pollHukamnama({ fetch: fakeFetch({}, 503), store, now: NOW })).rejects.toThrow(
      /503/,
    );
    expect(put).not.toHaveBeenCalled();
  });
});

describe("amritsarDate", () => {
  it("rolls over at midnight IST, 18:30 UTC", () => {
    expect(amritsarDate(new Date("2026-11-30T18:29:59Z"))).toBe("2026-11-30");
    expect(amritsarDate(new Date("2026-11-30T18:30:00Z"))).toBe("2026-12-01");
  });
});
