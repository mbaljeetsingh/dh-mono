import { type Day, parseDay, sgpcAudioUrl } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { describe, expect, it, vi } from "vite-plus/test";

import { githubDispatch, requestAlignments } from "./align-trigger.ts";
import { type Kind, mismatchKey, requestedKey, textOf, timingsKey } from "./timings.ts";

const DATE = "2026-12-01";
const MODIFIED = "2026-12-01T00:33:57.000Z";
const NOW = new Date("2026-12-01T00:40:00Z");
const later = (hours: number) => new Date(NOW.getTime() + hours * 3600 * 1000);
const day: Day = {
  ...parseDay(fixture),
  audio: { recitation: { url: sgpcAudioUrl("2026-12-01", "recitation"), lastModified: MODIFIED } },
};

function memory(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  return {
    files,
    store: {
      get: async (k: string) => files.get(k) ?? null,
      put: async (k: string, v: string) => void files.set(k, v),
    },
  };
}

describe("requestAlignments", () => {
  it("starts align.yml for kinds that have audio and no timings", async () => {
    const { store, files } = memory();
    const dispatch = vi.fn(async () => {});
    expect(await requestAlignments(day, store, dispatch, NOW)).toEqual(["recitation"]);
    expect(dispatch).toHaveBeenCalledWith(day.date, "recitation");
    expect(files.get(requestedKey(day.date, "recitation"))).toContain(MODIFIED);

    expect(await requestAlignments(day, store, dispatch, NOW)).toEqual([]);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it("tries again next poll when GitHub refuses", async () => {
    const { store, files } = memory();
    const failing = vi.fn(async () => {
      throw new Error("GitHub answered 502");
    });
    await expect(requestAlignments(day, store, failing, NOW)).rejects.toThrow(/502/);
    expect(files.has(requestedKey(day.date, "recitation"))).toBe(false);
  });

  it("asks again when SGPC replaces the file, and not while an upload for it waits", async () => {
    const { store } = memory({
      [requestedKey(day.date, "recitation")]: JSON.stringify({
        lastModified: "2026-12-01T00:10:00.000Z",
        text: day.verses.map((v) => v.id).join(","),
        tries: 3,
        at: NOW.toISOString(),
      }),
    });
    const dispatch = vi.fn(async () => {});
    expect(await requestAlignments(day, store, dispatch, NOW)).toEqual(["recitation"]);

    const waiting = memory({
      [timingsKey(day.date, "recitation")]: JSON.stringify({
        lastModified: "2026-12-01T00:33:57+00:00",
      }),
    });
    expect(await requestAlignments(day, waiting.store, dispatch, NOW)).toEqual([]);
  });

  it("tries a run that left no timings again, an hour apart, three times in all", async () => {
    const { store } = memory();
    const dispatch = vi.fn(async () => {});
    const at = (hours: number) => requestAlignments(day, store, dispatch, later(hours));
    expect(await at(0)).toEqual(["recitation"]);
    expect(await at(0.5)).toEqual([]);
    expect(await at(1)).toEqual(["recitation"]);
    expect(await at(2)).toEqual(["recitation"]);
    expect(await at(3)).toEqual([]);
    expect(await at(300)).toEqual([]);
  });

  it("starts afresh when the day's text is corrected", async () => {
    const { store } = memory();
    const dispatch = vi.fn(async () => {});
    for (const h of [0, 1, 2]) await requestAlignments(day, store, dispatch, later(h));
    const corrected: Day = { ...day, verses: day.verses.slice(1) };
    expect(await requestAlignments(corrected, store, dispatch, later(2.1))).toEqual(["recitation"]);
  });

  it("asks again when the upload waiting was made from another text", async () => {
    const upload = (text: string) =>
      memory({
        [timingsKey(day.date, "recitation")]: JSON.stringify({
          lastModified: "2026-12-01T00:33:57+00:00",
          text,
        }),
      });
    const dispatch = vi.fn(async () => {});
    const own = day.verses.map((v) => v.id).join(",");
    expect(await requestAlignments(day, upload(own).store, dispatch, NOW)).toEqual([]);
    const before = day.verses
      .slice(1)
      .map((v) => v.id)
      .join(",");
    expect(await requestAlignments(day, upload(before).store, dispatch, NOW)).toEqual([
      "recitation",
    ]);
  });

  it("asks no more after a mismatch, until the text or the file changes", async () => {
    const text = day.verses.map((v) => v.id).join(",");
    const report = (lastModified: string, t = text) =>
      JSON.stringify({ lastModified, text: t, at: NOW.toISOString() });
    const dispatch = vi.fn(async () => {});

    const reported = memory({ [mismatchKey(day.date, "recitation")]: report(MODIFIED) });
    expect(await requestAlignments(day, reported.store, dispatch, later(5))).toEqual([]);

    const corrected: Day = { ...day, verses: day.verses.slice(1) };
    expect(await requestAlignments(corrected, reported.store, dispatch, later(5))).toEqual([
      "recitation",
    ]);

    const reuploaded = memory({
      [mismatchKey(day.date, "recitation")]: report("2026-11-30T00:00:00Z"),
    });
    expect(await requestAlignments(day, reuploaded.store, dispatch, later(5))).toEqual([
      "recitation",
    ]);
  });

  // SGPC refuses our server (since 30 Dec 2026), so it can't see whether a file is there.
  describe("looking for recordings SGPC won't tell our server about", () => {
    const unseen: Day = { ...day, audio: {} };
    const BOTH = ["recitation", "katha"] as const;
    /** On the day, in Amritsar. */
    const ist = (time: string) => new Date(`2026-12-01T${time}:00+05:30`);
    const looker = (d: Day = unseen, initial: Record<string, string> = {}) => {
      const { store, files } = memory(initial);
      const dispatch = vi.fn(async () => {});
      return {
        files,
        dispatch,
        at: (now: Date, unanswered: readonly Kind[] = BOTH, asked = d) =>
          requestAlignments(asked, store, dispatch, now, unanswered),
      };
    };

    it("starts align.yml for them, and not for those SGPC says aren't there", async () => {
      const { at, dispatch } = looker();
      expect(await at(ist("06:00"), [])).toEqual([]);
      expect(await at(ist("06:00"))).toEqual(["recitation"]);
      expect(dispatch).toHaveBeenCalledWith(DATE, "recitation");
      // The next polls, minutes later, leave that run to wait for the file.
      expect(await at(ist("06:02"))).toEqual([]);
      expect(await at(ist("06:58"))).toEqual([]);
      expect(dispatch).toHaveBeenCalledTimes(1);
    });

    it("doesn't look for today's Katha before the morning it comes in", async () => {
      const { at } = looker();
      expect(await at(ist("06:00"), ["katha"])).toEqual([]);
      expect(await at(ist("08:44"), ["katha"])).toEqual([]);
      expect(await at(ist("08:45"), ["katha"])).toEqual(["katha"]);
      expect(await at(ist("08:50"), ["katha"])).toEqual([]);
    });

    it("keeps looking for today's every hour, then three times more once the day is past", async () => {
      const { at } = looker();
      for (let hour = 6; hour <= 18; hour++)
        expect(await at(ist(`${String(hour).padStart(2, "0")}:00`), ["recitation"])).toEqual([
          "recitation",
        ]);
      const next = (hours: number) => new Date(ist("09:00").getTime() + (24 + hours) * 3600_000);
      expect(await at(next(0))).toEqual(["recitation", "katha"]);
      expect(await at(next(0.5))).toEqual([]);
      expect(await at(next(1))).toEqual(["recitation", "katha"]);
      expect(await at(next(2))).toEqual(["recitation", "katha"]);
      expect(await at(next(3))).toEqual([]);
      expect(await at(next(300))).toEqual([]);
    });

    it("starts afresh for a corrected text, and once SGPC says which file it has", async () => {
      const { at } = looker();
      await at(ist("06:00"), ["recitation"]);
      const corrected: Day = { ...unseen, verses: day.verses.slice(1) };
      expect(await at(ist("06:10"), ["recitation"], corrected)).toEqual(["recitation"]);
      expect(await at(ist("06:12"), [], { ...corrected, audio: day.audio })).toEqual([
        "recitation",
      ]);
    });

    it("looks again each hour after a mismatch: SGPC may have replaced the file", async () => {
      const { at, files } = looker();
      expect(await at(ist("06:00"), ["recitation"])).toEqual(["recitation"]);
      const report = { lastModified: MODIFIED, text: textOf(day), at: NOW.toISOString() };
      files.set(mismatchKey(DATE, "recitation"), JSON.stringify(report));
      expect(await at(ist("06:30"), ["recitation"])).toEqual([]);
      expect(await at(ist("07:00"), ["recitation"])).toEqual(["recitation"]);
    });

    it("asks no more after a past day's mismatch, until the text changes", async () => {
      const report = { lastModified: MODIFIED, text: textOf(day), at: NOW.toISOString() };
      const { at } = looker(unseen, {
        [mismatchKey(DATE, "recitation")]: JSON.stringify(report),
      });
      expect(await at(later(24), ["recitation"])).toEqual([]);
      const corrected: Day = { ...unseen, verses: day.verses.slice(1) };
      expect(await at(later(24), ["recitation"], corrected)).toEqual(["recitation"]);
    });
  });

  it("leaves days that already have timings alone", async () => {
    const aligned: Day = {
      ...day,
      audio: { recitation: { ...day.audio.recitation!, lines: [{ verse: 0, start: 0, end: 1 }] } },
    };
    const dispatch = vi.fn(async () => {});
    expect(await requestAlignments(aligned, memory().store, dispatch, NOW)).toEqual([]);
  });
});

describe("githubDispatch", () => {
  it("posts a workflow_dispatch with date and kind", async () => {
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(url).toBe(
        "https://api.github.com/repos/owner/dh-mono/actions/workflows/align.yml/dispatches",
      );
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer t");
      expect(JSON.parse(init?.body as string)).toEqual({
        ref: "main",
        inputs: { date: "2026-12-01", kind: "katha" },
      });
      return new Response(null, { status: 204 });
    }) as unknown as typeof globalThis.fetch;
    await githubDispatch({ fetch, token: "t", repository: "owner/dh-mono" })("2026-12-01", "katha");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
