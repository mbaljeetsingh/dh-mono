import {
  banidbAngUrl,
  banidbShabadsUrl,
  banidbUrlFor,
  type Day,
  parseDay,
  SGPC_HUKAMNAMA_URL,
  sgpcAudioUrl,
} from "@dh/core";
import banidb from "@dh/core/fixtures/banidb-2026-12-01.json";
import sgpcDays from "@dh/core/fixtures/sgpc-days.json";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  BANIDB_TODAY,
  type DayStore,
  dayKey,
  markAlerted,
  pollHukamnama,
  refreshDay,
  sgpcKey,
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

/** SGPC's answer about a file: its Last-Modified, null for no file (404), or a status. */
type Head = string | null | number | Error;
type Heads = { recitation?: Head; katha?: Head };

/** SGPC's answer for 1 Dec 2026, and BaniDB's lines for Angs 622 to 624 and its shabad 2356. */
const SGPC_DAY = sgpcDays["2026-12-01"];
const NOT_OUT = { supported: false, hukamnama: { date: DATE, message: "No Hukamnama Available" } };
// The three Angs' lines, served as Ang 623 (the matcher reads them as one run).
const ANG_PAGES: Record<string, unknown> = {
  [banidbAngUrl(622)]: { page: [] },
  [banidbAngUrl(623)]: {
    page: SGPC_DAY.lines.map((l) => ({
      shabadId: l.shabadId,
      verseId: l.verseId,
      verse: { unicode: l.gurmukhi },
    })),
  },
  [banidbAngUrl(624)]: { page: [] },
};

interface Sources {
  /** SGPC's answer: not out yet unless given. */
  sgpc?: unknown;
  banidbStatus?: number;
  /** BaniDB's latest Hukamnama, if not 1 Dec's. */
  banidbToday?: unknown;
}

function fakeFetch(heads: Heads = {}, banidbStatus = 200, sources: Sources = {}) {
  const { recitation = RECITATION_MODIFIED, katha = KATHA_MODIFIED } = heads;
  const { sgpc = NOT_OUT, banidbToday = banidb } = sources;
  return vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === BANIDB_TODAY) return Response.json(banidbToday, { status: banidbStatus });
    if (url === SGPC_HUKAMNAMA_URL) {
      expect(init?.method).toBe("POST");
      // A hung SGPC must give up, so the poll can ask BaniDB.
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      if (sgpc instanceof Error) throw sgpc;
      return Response.json(sgpc);
    }
    if (url in ANG_PAGES) return Response.json(ANG_PAGES[url]);
    // One shabad comes back on its own.
    if (url === banidbShabadsUrl([2356])) return Response.json(banidb.shabads[0]);
    const header = url === RECITATION_URL ? recitation : url === KATHA_URL ? katha : undefined;
    if (header === undefined) throw new Error(`unexpected fetch ${url}`);
    expect(init?.method).toBe("HEAD");
    if (header instanceof Error) throw header;
    if (typeof header !== "string") return new Response(null, { status: header ?? 404 });
    return new Response(null, { headers: { "last-modified": header } });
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

  it("gives the day its row in the day index each run, and never waits on it", async () => {
    const { store, read } = memoryStore();
    const index = vi.fn(async (_days: readonly Day[]) => {});
    index.mockRejectedValueOnce(new Error("D1 is down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const poll = () => pollHukamnama({ fetch: fakeFetch(), store: { ...store, index }, now: NOW });

    // The row failed; the day is out and its alert goes.
    expect((await poll()).firstPublished).toBe(true);
    expect(read(TODAY_KEY).date).toBe(DATE);
    expect(log).toHaveBeenCalledOnce();
    // Nothing has changed since, and the row is still written.
    expect((await poll()).wrote).toEqual([]);
    expect(index.mock.calls.map(([days]) => days.map((d) => d.date))).toEqual([[DATE], [DATE]]);
    log.mockRestore();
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

    // From 30 Dec 2026 SGPC answered our server 403, while GitHub still got the files.
    describe("while SGPC refuses our server", () => {
      const refused = { recitation: 403, katha: 403 };
      const at = (time: string) => new Date(`2026-12-01T${time}:00Z`);

      it("says which recordings it couldn't find out about, not that there are none", async () => {
        const poll = (heads: Heads) =>
          pollHukamnama({ fetch: fakeFetch(heads), store: memoryStore().store, now: NOW });
        const result = await poll(refused);
        expect(result.unanswered).toEqual(["recitation", "katha"]);
        expect(result.day.audio).toEqual({});
        expect((await poll({ katha: null })).unanswered).toEqual([]);
        expect((await poll({ katha: new Error("ECONNRESET") })).unanswered).toEqual(["katha"]);
        // No longer refused: found, as before.
        expect((await poll({})).unanswered).toEqual([]);
      });

      it("takes the file the aligner timed as the day's, and asks no more about it", async () => {
        const { store, files, read } = memoryStore();
        const poll = (heads: Heads, now: Date) =>
          pollHukamnama({ fetch: fakeFetch(heads), store, now });
        await poll(refused, NOW);
        files.set(timingsKey(DATE, "katha"), JSON.stringify({ ...katha, text: "" }));
        files.set(timingsKey(DATE, "recitation"), JSON.stringify(recitation));

        const result = await poll(refused, at("04:10"));
        // The Katha's timings are of another text, but the file they name is still the day's.
        expect(result.timings).toEqual({ recitation: "merged", katha: "other-text" });
        expect(result.unanswered).toEqual([]);
        const { audio } = read(dayKey(DATE));
        expect(audio.recitation).toEqual({ ...recitation });
        expect(audio.katha).toEqual({ url: KATHA_URL, lastModified: katha.lastModified });
        expect(read(TODAY_KEY).audio).toEqual(audio);

        expect((await poll(refused, at("04:15"))).wrote).toEqual([]);
        // SGPC answers again, with that file: the same day. With another: its timings go.
        expect((await poll({}, at("04:20"))).wrote).toEqual([]);
        const replaced = await poll({ recitation: "Tue, 01 Dec 2026 05:00:00 GMT" }, at("05:02"));
        expect(replaced.timings.recitation).toBe("stale");
        expect(replaced.day.audio.recitation?.lines).toBeUndefined();
      });

      it("keeps the recordings it already knew of", async () => {
        const { store, files, read } = memoryStore();
        await pollHukamnama({ fetch: fakeFetch(), store, now: NOW });
        const known = read(dayKey(DATE)).audio;
        // Left from the file SGPC had before this one.
        const before = { ...recitation, lastModified: "2026-11-30T23:50:00+00:00" };
        files.set(timingsKey(DATE, "recitation"), JSON.stringify(before));
        const result = await pollHukamnama({ fetch: fakeFetch(refused), store, now: later });
        expect(result).toMatchObject({ wrote: [], unanswered: [] });
        expect(result.timings).toEqual({ recitation: "stale" });
        expect(read(dayKey(DATE)).audio).toEqual(known);
      });

      it("moves on to a file SGPC replaced, once the timings it had are gone", async () => {
        const { store, files, read } = memoryStore();
        const poll = (sources: Sources) =>
          pollHukamnama({ fetch: fakeFetch(refused, 200, sources), store, now: later });
        await poll({});
        files.set(timingsKey(DATE, "recitation"), JSON.stringify(recitation));
        expect((await poll({})).timings).toEqual({ recitation: "merged" });
        // The aligner's next file is another, but the day's timings stand until the text changes.
        const replaced = { ...recitation, lastModified: "2026-12-01T01:10:00+00:00" };
        files.set(timingsKey(DATE, "recitation"), JSON.stringify(replaced));
        expect((await poll({})).timings).toEqual({ recitation: "stale" });
        expect(read(dayKey(DATE)).audio.recitation).toEqual({ ...recitation });

        const held = read(dayKey(DATE));
        const { url, lastModified } = held.audio.recitation!;
        const untimed = { ...held, audio: { recitation: { url, lastModified } } };
        files.set(dayKey(DATE), JSON.stringify(untimed));
        expect((await poll({})).timings).toEqual({ recitation: "merged" });
        expect(read(dayKey(DATE)).audio.recitation).toEqual({ ...replaced });
      });

      it("has nothing to find out about days from before SGPC kept recordings", async () => {
        const asked = async (day: string) => {
          const [year, month, date] = day.split("-").map(Number);
          const fetch = vi.fn(async (input: string | URL | Request) => {
            const url = input instanceof Request ? input.url : input.toString();
            return url.startsWith("https://hs.sgpc.net/")
              ? new Response(null, { status: 403 })
              : Response.json({ ...banidb, date: { gregorian: { year, month, date } } });
          }) as unknown as typeof globalThis.fetch;
          const result = await refreshDay(day, { fetch, store: memoryStore().store, now: NOW });
          return result.missing ? "missing" : result.unanswered;
        };
        expect(await asked("2012-05-01")).toEqual([]);
        expect(await asked("2014-05-01")).toEqual(["katha"]);
        expect(await asked("2018-05-01")).toEqual(["recitation", "katha"]);
      });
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

describe("today's shabads from SGPC", () => {
  // BaniDB still has 30 Nov's at 6:01 AM on 1 Dec.
  const lagging = { ...banidb, date: { gregorian: { year: 2026, month: 11, date: 30 } } };

  it("writes the day from SGPC's text while BaniDB is still on yesterday, and alerts", async () => {
    const { store, files, read } = memoryStore();
    const fetch = fakeFetch({}, 200, { sgpc: SGPC_DAY.sgpc, banidbToday: lagging });
    const result = await pollHukamnama({ fetch, store, now: NOW });

    expect(result).toMatchObject({ date: DATE, source: "sgpc", firstPublished: true });
    expect(read(dayKey(DATE)).shabad.id).toBe(2356);
    expect(read(TODAY_KEY).date).toBe(DATE);
    expect(JSON.parse(files.get(sgpcKey(DATE))!)).toEqual([2356]);
    expect(fetch.mock.calls.map(([url]) => String(url))).not.toContain(BANIDB_TODAY);
  });

  it("looks nothing up again once the day is built from that text", async () => {
    const { store } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch({}, 200, { sgpc: SGPC_DAY.sgpc }), store, now: NOW });
    const fetch = fakeFetch({}, 200, { sgpc: SGPC_DAY.sgpc });
    const result = await pollHukamnama({ fetch, store, now: NOW });

    expect(result).toMatchObject({ source: "sgpc", wrote: [] });
    const urls = fetch.mock.calls.map(([url]) => String(url));
    expect(urls).not.toContain(banidbAngUrl(623));
    expect(urls).not.toContain(banidbShabadsUrl([2356]));
  });

  it("asks BaniDB when SGPC is down, or has nothing for today yet", async () => {
    for (const sgpc of [new Error("ECONNRESET"), NOT_OUT, sgpcDays["2026-12-07"].sgpc]) {
      const { store, files } = memoryStore();
      const result = await pollHukamnama({ fetch: fakeFetch({}, 200, { sgpc }), store, now: NOW });
      expect(result).toMatchObject({ date: DATE, source: "banidb" });
      expect(files.has(sgpcKey(DATE))).toBe(false);
    }
  });

  it("keeps SGPC's shabads when BaniDB answers for the same day with its own", async () => {
    const { store, read } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch({}, 200, { sgpc: SGPC_DAY.sgpc }), store, now: NOW });
    const sgpcVerses = read(dayKey(DATE)).verses;

    // The next morning, before SGPC has 2 Dec: BaniDB serves 1 Dec, a verse short.
    const short = {
      ...banidb,
      shabads: [{ ...banidb.shabads[0]!, verses: banidb.shabads[0]!.verses.slice(0, -1) }],
    };
    const next = new Date("2026-12-01T22:00:00Z");
    const result = await pollHukamnama({
      fetch: fakeFetch({}, 200, { banidbToday: short }),
      store,
      now: next,
    });
    expect(result).toMatchObject({ date: DATE, source: "banidb", wrote: [] });
    expect(read(dayKey(DATE)).verses).toEqual(sgpcVerses);
  });

  it("keeps only the stretch SGPC read of a long shabad, then and on rebuilding", async () => {
    // As SGPC reads a few pauris of Oankar: here 2356's second verse alone.
    const verses = banidb.shabads[0]!.verses;
    const one = verses.findIndex((v) => /॥੧॥\s*$/.test(v.verse.unicode));
    const two = verses.findIndex((v) => /॥੨॥\s*$/.test(v.verse.unicode));
    const text = verses
      .slice(one + 1, two + 1)
      .map((v) => v.verse.unicode)
      .join(" ");
    const sgpc = { ...SGPC_DAY.sgpc, hukamnama: { ...SGPC_DAY.sgpc.hukamnama, ghukamnama: text } };
    const { store, files, read } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch({}, 200, { sgpc }), store, now: NOW });

    const ids = verses.slice(one + 1, two + 1).map((v) => v.verseId);
    expect(read(dayKey(DATE)).verses.map((v) => v.id)).toEqual(ids);
    expect(JSON.parse(files.get(sgpcKey(DATE))!)).toEqual({
      shabads: [2356],
      from: ids[0],
      to: ids.at(-1),
    });
    const later = new Date("2026-12-02T10:00:00Z");
    const result = await refreshDay(DATE, { fetch: fakeFetch(), store, now: later });
    expect(result).toMatchObject({ missing: false, wrote: false });
  });

  it("rebuilds a past day from SGPC's shabads, not BaniDB's for that date", async () => {
    const { store, files } = memoryStore();
    await pollHukamnama({ fetch: fakeFetch({}, 200, { sgpc: SGPC_DAY.sgpc }), store, now: NOW });
    const fetch = fakeFetch();
    const result = await refreshDay(DATE, { fetch, store, now: new Date("2026-12-02T10:00:00Z") });

    expect(result).toMatchObject({ missing: false, wrote: false });
    const urls = fetch.mock.calls.map(([url]) => String(url));
    expect(urls).toContain(banidbShabadsUrl([2356]));
    expect(urls).not.toContain(banidbUrlFor(DATE));
    expect(files.has(sgpcKey(DATE))).toBe(true);
  });
});

describe("timings made from an earlier text", () => {
  it("are not merged after SGPC's shabads replace BaniDB's", async () => {
    const { store, files, read } = memoryStore();
    // BaniDB's 1 Dec, a verse short, first; then SGPC's.
    const short = {
      ...banidb,
      shabads: [{ ...banidb.shabads[0]!, verses: banidb.shabads[0]!.verses.slice(0, -1) }],
    };
    await pollHukamnama({ fetch: fakeFetch({}, 200, { banidbToday: short }), store, now: NOW });
    const shortText = read(dayKey(DATE))
      .verses.map((v) => v.id)
      .join(",");
    await pollHukamnama({ fetch: fakeFetch({}, 200, { sgpc: SGPC_DAY.sgpc }), store, now: NOW });

    // The run started for BaniDB's text uploads after the text changed.
    files.set(
      timingsKey(DATE, "recitation"),
      JSON.stringify({
        url: RECITATION_URL,
        lastModified: "2026-12-01T00:33:57+00:00",
        text: shortText,
        lines: [{ verse: 0, start: 2, end: 6 }],
      }),
    );
    const result = await pollHukamnama({
      fetch: fakeFetch({}, 200, { sgpc: SGPC_DAY.sgpc }),
      store,
      now: NOW,
    });
    expect(result.timings).toEqual({ recitation: "other-text" });
    expect(read(dayKey(DATE)).audio.recitation?.lines).toBeUndefined();
  });
});

describe("SGPC failing after today's day is written", () => {
  it("keeps working on today's day, not BaniDB's older one", async () => {
    const { store } = memoryStore();
    const lagging = { ...banidb, date: { gregorian: { year: 2026, month: 11, date: 30 } } };
    await pollHukamnama({
      fetch: fakeFetch({}, 200, { sgpc: SGPC_DAY.sgpc, banidbToday: lagging }),
      store,
      now: NOW,
    });
    const later = new Date("2026-12-01T01:00:00Z");
    const result = await pollHukamnama({
      fetch: fakeFetch({}, 200, { sgpc: new Error("timeout"), banidbToday: lagging }),
      store,
      now: later,
    });
    expect(result).toMatchObject({ date: DATE, source: "banidb", wrote: [] });
  });
});
