import { type Day, parseDay, sgpcAudioUrl } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { describe, expect, it, vi } from "vite-plus/test";

import { githubDispatch, requestAlignments } from "./align-trigger.ts";
import { mismatchKey, requestedKey, timingsKey } from "./timings.ts";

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
