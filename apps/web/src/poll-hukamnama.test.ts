import { type Day, parseDay, sgpcAudioUrl } from "@dh/core";
import banidb from "@dh/core/fixtures/banidb-2026-12-01.json";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  BANIDB_TODAY,
  type DayStore,
  dayKey,
  markAlerted,
  pollHukamnama,
  TODAY_KEY,
} from "./poll-hukamnama.ts";
import { timingsKey } from "./pipeline/timings.ts";

const DATE = "2026-12-01";
const RECITATION_URL = sgpcAudioUrl(DATE, "recitation");
const KATHA_URL = sgpcAudioUrl(DATE, "katha");
// 6:01 AM in Amritsar on the day.
const NOW = new Date("2026-12-01T00:31:00Z");
// HTTP dates, as SGPC sends them. Both fall on 1 Dec in Amritsar.
const RECITATION_MODIFIED = "Tue, 01 Dec 2026 00:33:57 GMT";
const KATHA_MODIFIED = "Tue, 01 Dec 2026 03:57:05 GMT";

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

    expect(result).toMatchObject({
      date: DATE,
      wrote: [dayKey(DATE), TODAY_KEY],
      firstPublished: true,
      kathaReady: false,
    });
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

  it("asks for the morning alert again until it is queued", async () => {
    const { store } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
    // The cron failed between writing the day and queueing the alert.
    const later = new Date("2026-12-01T00:45:00Z");
    expect((await pollHukamnama({ fetch: fakeFetch(), store, now: later })).firstPublished).toBe(
      true,
    );
    await markAlerted(store, "hukamnama", DATE, later);
    expect((await pollHukamnama({ fetch: fakeFetch(), store, now: later })).firstPublished).toBe(
      false,
    );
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

  it("leaves out a recording SGPC has not uploaded yet", async () => {
    const { store, read } = memoryStore();
    await pollHukamnama({
      fetch: fakeFetch({ recitation: null, katha: null }),
      store,
      now: NOW,
    });
    expect(read(dayKey(DATE)).audio).toEqual({});
  });

  it("adds a recording when SGPC uploads it later in the morning", async () => {
    const { store, read } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch({ katha: null }), store, now: NOW });
    expect(read(dayKey(DATE)).audio.katha).toBeUndefined();

    const result = await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
    expect(result.wrote).toEqual([dayKey(DATE), TODAY_KEY]);
    expect(read(dayKey(DATE)).audio.katha?.url).toBe(KATHA_URL);
  });

  it("keeps the aligner's timings while the file is unchanged, and drops them when it is uploaded again", async () => {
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

    // SGPC uploads the day's recitation again: the old timings no longer fit it.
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

  describe("the aligner's timings", () => {
    // As the aligner writes them: its own spelling of SGPC's Last-Modified.
    const recitation = {
      url: RECITATION_URL,
      lastModified: "2026-12-01T00:33:57+00:00",
      durationSec: 417.5,
      lines: [
        { verse: 0, start: 2, end: 6 },
        { verse: 1, start: 6, end: 12 },
      ],
    };
    const katha = {
      url: KATHA_URL,
      lastModified: "2026-12-01T03:57:05+00:00",
      durationSec: 3600,
      chapters: [
        { start: 10, label: "Shabad read in full" },
        { start: 400, verse: 1 },
      ],
    };
    const later = new Date("2026-12-01T04:10:00Z");

    it("merges uploads made from the day's own files", async () => {
      const { store, files, read } = memoryStore();
      await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
      files.set(timingsKey(DATE, "recitation"), JSON.stringify(recitation));
      files.set(timingsKey(DATE, "katha"), JSON.stringify(katha));

      const result = await pollHukamnama({ fetch: fakeFetch(), store, now: later });

      expect(result.timings).toEqual({ recitation: "merged", katha: "merged" });
      expect(result.wrote).toEqual([dayKey(DATE), TODAY_KEY]);
      expect(result.kathaReady).toBe(true);
      const day = read(dayKey(DATE));
      expect(day.audio.recitation).toEqual({
        url: RECITATION_URL,
        lastModified: "2026-12-01T00:33:57.000Z",
        durationSec: 417.5,
        lines: recitation.lines,
      });
      expect(day.audio.katha?.chapters).toEqual(katha.chapters);
      expect(read(TODAY_KEY)).toEqual(day);

      // Until the alert is queued, every poll asks for it again (a failed send isn't lost).
      const retry = await pollHukamnama({ fetch: fakeFetch(), store, now: later });
      expect(retry.wrote).toEqual([]);
      expect(retry.kathaReady).toBe(true);

      // Once queued: no second "Katha is ready".
      await markAlerted(store, "katha", DATE, later);
      const again = await pollHukamnama({ fetch: fakeFetch(), store, now: later });
      expect(again.timings).toEqual({ recitation: "current", katha: "current" });
      expect(again.kathaReady).toBe(false);
    });

    it("ignores timings made from a file SGPC has since uploaded again", async () => {
      const { store, files, read } = memoryStore();
      const replaced = "Tue, 01 Dec 2026 01:10:00 GMT";
      await pollHukamnama({ fetch: fakeFetch({ recitation: replaced }), store, now: NOW });
      files.set(timingsKey(DATE, "recitation"), JSON.stringify(recitation));

      const result = await pollHukamnama({
        fetch: fakeFetch({ recitation: replaced }),
        store,
        now: later,
      });

      expect(result.timings).toEqual({ recitation: "stale" });
      expect(result.wrote).toEqual([]);
      expect(read(dayKey(DATE)).audio.recitation?.lines).toBeUndefined();
    });

    it("waits while the day has no recording for them, then merges on a later poll", async () => {
      const { store, files, read } = memoryStore();
      // Uploaded before the poll has seen the day's Katha file at SGPC.
      files.set(timingsKey(DATE, "katha"), JSON.stringify(katha));
      const early = await pollHukamnama({
        fetch: fakeFetch({ katha: null }),
        store,
        now: NOW,
      });
      expect(early.timings).toEqual({ katha: "waiting" });
      expect(read(dayKey(DATE)).audio.katha).toBeUndefined();
      expect(files.has(timingsKey(DATE, "katha"))).toBe(true);

      const result = await pollHukamnama({ fetch: fakeFetch(), store, now: later });
      expect(result.timings).toEqual({ katha: "merged" });
      expect(read(dayKey(DATE)).audio.katha?.chapters).toEqual(katha.chapters);
    });

    it("waits while the day itself does not exist yet", async () => {
      const { store, files } = memoryStore();
      // Timings for 2 Dec, while BaniDB still serves 1 Dec: nothing for 2 Dec is written.
      files.set(timingsKey("2026-12-02", "recitation"), JSON.stringify(recitation));
      const result = await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
      expect(result.date).toBe(DATE);
      expect(result.timings).toEqual({});
      expect(files.has(dayKey("2026-12-02"))).toBe(false);
      expect(files.has(timingsKey("2026-12-02", "recitation"))).toBe(true);
    });
  });
});
