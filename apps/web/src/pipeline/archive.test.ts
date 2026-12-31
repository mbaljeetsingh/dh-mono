import { ARCHIVE_START, banidbUrlFor, type Day, parseDay, sgpcAudioUrl } from "@dh/core";
import banidb from "@dh/core/fixtures/banidb-2026-12-01.json";
import { describe, expect, it, vi } from "vite-plus/test";

import { dayKey, TODAY_KEY } from "../poll-hukamnama.ts";
import {
  backfillIndex,
  handlePrepare,
  isPastDate,
  markPending,
  pendingKey,
  previousDate,
  processPending,
  sweep,
} from "./archive.ts";
import { mismatchKey, requestedKey, textOf, timingsKey } from "./timings.ts";

const DATE = "2026-12-01";
// 3 Dec, mid-morning in Amritsar: 1 Dec is a past day.
const NOW = new Date("2026-12-03T05:00:00Z");
const RECITATION_MODIFIED = "Tue, 01 Dec 2026 00:33:57 GMT";
/** A date BaniDB has corrected since we stored it (banidb-corrected.json). */
const CORRECTED = "2025-02-16";

function memory(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const store = {
    get: async (k: string) => files.get(k) ?? null,
    put: vi.fn(async (k: string, v: string) => void files.set(k, v)),
    list: async (prefix: string) => [...files.keys()].filter((k) => k.startsWith(prefix)),
    delete: async (k: string) => void files.delete(k),
    index: vi.fn(async (_days: readonly Day[]) => {}),
  };
  const read = (k: string): Day => parseDay(JSON.parse(files.get(k)!));
  return { files, store, read };
}

/** BaniDB for 1 Dec only; SGPC has the recitation but no Katha file. */
function fakeFetch(missing = false) {
  return vi.fn(async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === banidbUrlFor(DATE))
      return missing
        ? Response.json({ error: true, data: { error: "Hukamnama is missing for that date" } })
        : Response.json(banidb);
    if (url.startsWith("https://api.banidb.com/")) return new Response(null, { status: 404 });
    if (url === sgpcAudioUrl(DATE, "recitation"))
      return new Response(null, { headers: { "last-modified": RECITATION_MODIFIED } });
    return new Response(null, { status: 404 });
  }) as unknown as typeof fetch;
}

/** BaniDB for 1 Dec; SGPC refuses our server, as it has since 30 Dec 2026. */
const refused = vi.fn(async (input: string | URL | Request) => {
  const url = input instanceof Request ? input.url : input.toString();
  return url === banidbUrlFor(DATE)
    ? Response.json(banidb)
    : new Response(null, { status: url.startsWith("https://hs.sgpc.net/") ? 403 : 404 });
}) as unknown as typeof fetch;

const today = (date: string) =>
  JSON.stringify({ ...parseDay(JSON.parse(JSON.stringify(banidbDay()))), date });
function banidbDay() {
  return {
    version: 1,
    date: "2026-12-03",
    place: { id: "darbar-sahib", name: "Sri Darbar Sahib, Amritsar" },
    shabad: {
      id: 1,
      ang: 1,
      raag: { gurmukhi: "x", english: "x" },
      writer: { english: "x" },
      source: { gurmukhi: "x", english: "x" },
    },
    verses: [
      { id: 1, gurmukhi: "x", larivaar: "x", visraam: [], translations: {}, transliterations: {} },
    ],
    audio: {},
  };
}

describe("processPending", () => {
  it("writes a past day's text and dated recordings, never today.json", async () => {
    const { store, files, read } = memory({ [TODAY_KEY]: today("2026-12-03") });
    await markPending(store, "text", DATE, NOW);
    const done = await processPending({ fetch: fakeFetch(), store, now: NOW });

    expect(done).toEqual([{ date: DATE, reason: "text", outcome: "written" }]);
    const day = read(dayKey(DATE));
    expect(day.shabad.ang).toBe(623);
    expect(day.publishedAt).toBeUndefined();
    expect(day.audio).toEqual({
      recitation: {
        url: sgpcAudioUrl(DATE, "recitation"),
        lastModified: "2026-12-01T00:33:57.000Z",
      },
    });
    expect(files.has(pendingKey("text", DATE))).toBe(false);
    expect(read(TODAY_KEY).date).toBe("2026-12-03");
  });

  it("leaves the day today.json is on to the morning poll", async () => {
    const { store, files } = memory({ [TODAY_KEY]: today(DATE) });
    await markPending(store, "merge", DATE, NOW);
    expect(await processPending({ fetch: fakeFetch(), store, now: NOW })).toEqual([]);
    expect(files.has(pendingKey("merge", DATE))).toBe(true);
    expect(files.has(dayKey(DATE))).toBe(false);
  });

  it("drops a day's timings when its text is corrected", async () => {
    const { store, files, read } = memory({ [TODAY_KEY]: today("2026-12-03") });
    await markPending(store, "text", DATE, NOW);
    await processPending({ fetch: fakeFetch(), store, now: NOW });
    const right = read(dayKey(DATE));
    const recitation = { ...right.audio.recitation!, lines: [{ verse: 0, start: 2, end: 6 }] };
    files.set(
      dayKey(DATE),
      JSON.stringify({ ...right, verses: right.verses.slice(1), audio: { recitation } }),
    );
    files.set(timingsKey(DATE, "recitation"), JSON.stringify(recitation));

    await markPending(store, "text", DATE, NOW);
    await processPending({ fetch: fakeFetch(), store, now: NOW });
    expect(read(dayKey(DATE))).toEqual(right);
    expect(files.has(timingsKey(DATE, "recitation"))).toBe(false);
  });

  it("logs a date that fails and goes on with the rest of the run", async () => {
    const { store, files } = memory({ [TODAY_KEY]: today("2026-12-03") });
    // Left by an older build that let impossible dates through; BaniDB answers 500.
    files.set(pendingKey("align", "2026-11-31"), NOW.toISOString());
    await markPending(store, "text", DATE, NOW);
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (url === banidbUrlFor("2026-11-31"))
        return new Response("ER_WRONG_VALUE", { status: 500 });
      return fakeFetch()(input);
    }) as unknown as typeof globalThis.fetch;

    const done = await processPending({ fetch, store, now: NOW });
    expect(done.map((d) => [d.date, d.outcome.split(":")[0]])).toEqual([
      ["2026-11-31", "failed, dropped"],
      [DATE, "written"],
    ]);
    expect(files.has(pendingKey("align", "2026-11-31"))).toBe(false);
  });

  it("holds align markers to their share of a run", async () => {
    const { store } = memory({ [TODAY_KEY]: today("2026-12-03") });
    let date = "2026-11-30";
    for (let i = 0; i < 25; i++) {
      await markPending(store, "align", date, NOW);
      date = previousDate(date);
    }
    await markPending(store, "merge", DATE, NOW);
    const done = await processPending({ fetch: fakeFetch(true), store, now: NOW });
    expect(done.filter((d) => d.reason === "align")).toHaveLength(8);
    expect(done.find((d) => d.reason === "merge")?.date).toBe(DATE);
  });

  it("keeps the first time a date was asked for", async () => {
    const { store, files } = memory();
    await markPending(store, "align", DATE, NOW);
    await markPending(store, "align", DATE, new Date(NOW.getTime() + 3600_000));
    expect(files.get(pendingKey("align", DATE))).toBe(NOW.toISOString());
  });

  it("drops a date BaniDB has no Hukamnama for", async () => {
    const { store, files } = memory({ [TODAY_KEY]: today("2026-12-03") });
    await markPending(store, "align", DATE, NOW);
    const done = await processPending({ fetch: fakeFetch(true), store, now: NOW });
    expect(done[0]?.outcome).toBe("BaniDB has no Hukamnama");
    expect(files.has(pendingKey("align", DATE))).toBe(false);
  });

  it("starts the aligner for an opened day, then finishes once its timings are merged", async () => {
    const { store, files, read } = memory({ [TODAY_KEY]: today("2026-12-03") });
    const dispatch = vi.fn(async () => {});
    await markPending(store, "align", DATE, NOW);

    const first = await processPending({ fetch: fakeFetch(), store, now: NOW, dispatch });
    expect(first).toEqual([{ date: DATE, reason: "align", outcome: "aligning recitation" }]);
    expect(dispatch).toHaveBeenCalledWith(DATE, "recitation");
    expect(files.has(requestedKey(DATE, "recitation"))).toBe(true);
    expect(files.has(pendingKey("align", DATE))).toBe(true);

    // Not dispatched again while it waits.
    await processPending({ fetch: fakeFetch(), store, now: NOW, dispatch });
    expect(dispatch).toHaveBeenCalledTimes(1);

    // The aligner uploads; the upload endpoint leaves a merge marker.
    files.set(
      timingsKey(DATE, "recitation"),
      JSON.stringify({
        url: sgpcAudioUrl(DATE, "recitation"),
        lastModified: "2026-12-01T00:33:57+00:00",
        lines: [{ verse: 0, start: 2, end: 6 }],
      }),
    );
    await markPending(store, "merge", DATE, NOW);
    const done = await processPending({ fetch: fakeFetch(), store, now: NOW, dispatch });
    // The align pass already folds the timings in, so the merge marker finds nothing new.
    expect(done.map((d) => d.outcome)).toEqual(["timed", "unchanged"]);
    expect(read(dayKey(DATE)).audio.recitation?.lines).toHaveLength(1);
    expect([...files.keys()].filter((k) => k.startsWith("pending/"))).toEqual([]);
  });

  it("starts the aligner for an opened day SGPC won't tell our server about", async () => {
    const { store, files, read } = memory({ [TODAY_KEY]: today("2026-12-03") });
    const dispatch = vi.fn(async () => {});
    const run = () => processPending({ fetch: refused, store, now: NOW, dispatch });
    await markPending(store, "align", DATE, NOW);
    expect(await run()).toEqual([
      { date: DATE, reason: "align", outcome: "aligning recitation, katha" },
    ]);
    // Kept until its timings are in, not dropped as a day with nothing to time.
    expect((await run())[0]?.outcome).toBe("waiting");
    expect(dispatch).toHaveBeenCalledTimes(2);

    for (const [kind, timings] of [
      ["recitation", { lines: [{ verse: 0, start: 2, end: 6 }] }],
      ["katha", { chapters: [{ verse: 0, start: 2 }] }],
    ] as const) {
      const lastModified = "2026-12-01T03:57:05+00:00";
      const upload = { url: sgpcAudioUrl(DATE, kind), lastModified, ...timings };
      files.set(timingsKey(DATE, kind), JSON.stringify(upload));
    }
    expect((await run())[0]?.outcome).toBe("timed");
    expect(read(dayKey(DATE)).audio.katha?.chapters).toHaveLength(1);
    expect(files.has(pendingKey("align", DATE))).toBe(false);
  });

  it("lets go of a day once SGPC's missing recording has been looked for", async () => {
    const { store, files } = memory({ [TODAY_KEY]: today("2026-12-03") });
    const dispatch = vi.fn(async () => {});
    const hour = (n: number) => new Date(NOW.getTime() + n * 3600 * 1000);
    const run = async (now: Date) =>
      (await processPending({ fetch: refused, store, now, dispatch }))[0]?.outcome;
    await markPending(store, "align", DATE, NOW);
    expect(await run(NOW)).toBe("aligning recitation, katha");
    const upload = {
      url: sgpcAudioUrl(DATE, "recitation"),
      lastModified: "2026-12-01T00:33:57+00:00",
      lines: [{ verse: 0, start: 2, end: 6 }],
    };
    files.set(timingsKey(DATE, "recitation"), JSON.stringify(upload));
    expect(await run(hour(1))).toBe("aligning katha");
    expect(await run(hour(2))).toBe("aligning katha");
    expect(await run(hour(2.2))).toBe("no katha found");
    expect(files.has(pendingKey("align", DATE))).toBe(false);
    // Opened again: nothing more is started, and it's let go of at once.
    await markPending(store, "align", DATE, hour(3));
    expect(await run(hour(3))).toBe("no katha found");
    expect(dispatch).toHaveBeenCalledTimes(4);
  });

  it("lets go of a day SGPC has another text's recording for, but not of one still untimed", async () => {
    const { store, files, read } = memory({ [TODAY_KEY]: today("2026-12-03") });
    const run = async () =>
      (await processPending({ fetch: refused, store, now: NOW, dispatch: async () => {} }))[0]
        ?.outcome;
    await markPending(store, "align", DATE, NOW);
    await run();
    const report = (kind: "recitation" | "katha") =>
      files.set(
        mismatchKey(DATE, kind),
        JSON.stringify({ lastModified: NOW.toISOString(), text: textOf(read(dayKey(DATE))) }),
      );
    report("recitation");
    expect(await run()).toBe("waiting");
    report("katha");
    expect(await run()).toBe("no recitation, katha found");
    expect(files.has(pendingKey("align", DATE))).toBe(false);
  });

  it("gives up on an opened day whose timings never came, after a day", async () => {
    const { store, files } = memory({ [TODAY_KEY]: today("2026-12-03") });
    await markPending(store, "align", DATE, new Date(NOW.getTime() - 25 * 3600 * 1000));
    const done = await processPending({ fetch: fakeFetch(), store, now: NOW });
    expect(done[0]?.outcome).toBe("gave up waiting for timings");
    expect(files.has(pendingKey("align", DATE))).toBe(false);
  });
});

describe("sweep", () => {
  it("queues the next past days newest first and remembers where it stopped", async () => {
    const { store, files } = memory();
    expect(await sweep(store, NOW)).toBe(208);
    expect(files.has(pendingKey("align", "2026-12-02"))).toBe(true);
    expect(files.has(pendingKey("align", "2026-11-25"))).toBe(true);
    expect(files.has(pendingKey("align", "2026-11-24"))).toBe(false);
    expect(files.get("sweep/align-next")).toBe("2026-11-24");
    expect(files.has(pendingKey("text", "2026-12-02"))).toBe(true);

    await sweep(store, NOW);
    expect(files.has(pendingKey("align", "2026-11-24"))).toBe(true);
  });

  it("stops at the start of the archive", async () => {
    const { store, files } = memory({
      "sweep/align-next": "2002-01-03",
      "sweep/text-next": "2002-01-01",
    });
    expect(await sweep(store, NOW)).toBe(4);
    expect(files.has(pendingKey("align", ARCHIVE_START))).toBe(true);
    expect(files.get("sweep/align-next")).toBe("2001-12-31");
    expect(await sweep(store, NOW)).toBe(0);
  });

  it("steps back across months and years", () => {
    expect(previousDate("2026-03-01")).toBe("2026-02-28");
    expect(previousDate("2024-01-01")).toBe("2023-12-31");
  });
});

describe("backfillIndex", () => {
  const indexed = (store: ReturnType<typeof memory>["store"]) =>
    store.index.mock.calls.flatMap(([days]) => days.map((d) => d.date));

  it("gives every day held its row once, newest first, down to the start of the archive", async () => {
    const held = ["2026-12-03", "2026-12-01", "2026-01-15", "2002-01-01"];
    const { store } = memory(Object.fromEntries(held.map((d) => [dayKey(d), today(d)])));
    expect(await backfillIndex(store, NOW)).toBe(2);
    let runs = 1;
    while (indexed(store).length < held.length && runs < 100) {
      await backfillIndex(store, NOW);
      runs++;
    }
    expect(indexed(store)).toEqual(held);
    // 9,103 days at 300 a run.
    expect(runs).toBe(31);

    store.index.mockClear();
    expect(await backfillIndex(store, NOW)).toBe(0);
    expect(store.index).not.toHaveBeenCalled();
  });

  it("has a day stored with the wrong text built again rather than indexed", async () => {
    const { store, files } = memory({
      [dayKey(CORRECTED)]: today(CORRECTED),
      "sweep/index-next": CORRECTED,
    });
    expect(await backfillIndex(store, NOW)).toBe(0);
    expect(indexed(store)).toEqual([]);
    expect(files.has(pendingKey("text", CORRECTED))).toBe(true);
  });

  it("does the same days again when the database couldn't be written", async () => {
    const { store } = memory({ [dayKey(DATE)]: today(DATE) });
    store.index.mockRejectedValueOnce(new Error("D1 is down"));
    await expect(backfillIndex(store, NOW)).rejects.toThrow("D1 is down");
    expect(await backfillIndex(store, NOW)).toBe(1);
    expect(indexed(store)).toEqual([DATE, DATE]);
  });
});

describe("handlePrepare", () => {
  const post = (date: string) =>
    handlePrepare(new Request("https://x/api/days/x/prepare", { method: "POST" }), date, {
      store: memory().store,
      now: NOW,
    });

  it("queues a past day", async () => {
    const res = await post(DATE);
    expect(res.status).toBe(202);
  });

  it("refuses today, the future, before the archive, and nonsense", async () => {
    for (const date of ["2026-12-03", "2027-01-01", "2001-12-31", "yesterday"])
      expect((await post(date)).status).toBe(404);
  });

  it("starts the aligner straight away while the budget allows, once per file", async () => {
    const { store } = memory();
    const dispatch = vi.fn(async () => {});
    const startNow = vi.fn(async () => true);
    const prepare = () =>
      handlePrepare(new Request("https://x/api/days/x/prepare", { method: "POST" }), DATE, {
        store,
        now: NOW,
        fetch: fakeFetch() as unknown as typeof fetch,
        dispatch,
        startNow,
      });
    expect(await (await prepare()).json()).toEqual({ queued: DATE, started: ["recitation"] });
    expect(dispatch).toHaveBeenCalledWith(DATE, "recitation");
    // Asked again: already requested for this file, so nothing new starts, and the
    // site-wide budget isn't spent on it.
    expect(await (await prepare()).json()).toEqual({ queued: DATE, started: [] });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(startNow).toHaveBeenCalledTimes(1);
    // Over budget: queued for the archive only.
    const over = memory();
    const res = await handlePrepare(
      new Request("https://x/api/days/x/prepare", { method: "POST" }),
      DATE,
      {
        store: over.store,
        now: NOW,
        fetch: fakeFetch() as unknown as typeof fetch,
        dispatch,
        startNow: async () => false,
      },
    );
    expect(await res.json()).toEqual({ queued: DATE, started: [] });
    expect(over.files.has(pendingKey("align", DATE))).toBe(true);
  });

  it("starts it for recordings SGPC won't tell our server about", async () => {
    const startNow = vi.fn(async () => true);
    const res = await handlePrepare(
      new Request("https://x/api/days/x/prepare", { method: "POST" }),
      DATE,
      { store: memory().store, now: NOW, fetch: refused, dispatch: async () => {}, startNow },
    );
    expect(await res.json()).toEqual({ queued: DATE, started: ["recitation", "katha"] });
    expect(startNow).toHaveBeenCalledTimes(2);
  });

  it("asks nothing of BaniDB, SGPC or the budget once the visitor's share is spent", async () => {
    const { store, files } = memory();
    const fetch = vi.fn(fakeFetch());
    const startNow = vi.fn(async () => true);
    const res = await handlePrepare(
      new Request("https://x/api/days/x/prepare", { method: "POST" }),
      DATE,
      {
        store,
        now: NOW,
        fetch: fetch as unknown as typeof globalThis.fetch,
        dispatch: async () => {},
        mayTry: async () => false,
        startNow,
      },
    );
    expect(await res.json()).toEqual({ queued: DATE, started: [] });
    expect(files.has(pendingKey("align", DATE))).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    expect(startNow).not.toHaveBeenCalled();
  });
});

describe("isPastDate", () => {
  it("takes only real calendar dates", () => {
    expect(isPastDate("2026-11-30", NOW)).toBe(true);
    for (const d of ["2026-11-31", "2026-02-30", "2026-12-00", "2026-13-01", "2026-1-01"])
      expect(isPastDate(d, NOW)).toBe(false);
    expect(isPastDate("2024-02-29", NOW)).toBe(true);
  });
});
