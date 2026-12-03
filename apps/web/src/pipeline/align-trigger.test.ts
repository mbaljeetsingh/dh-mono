import { type Day, parseDay, sgpcAudioUrl } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { describe, expect, it, vi } from "vite-plus/test";

import { githubDispatch, requestAlignments } from "./align-trigger.ts";
import { requestedKey, timingsKey } from "./timings.ts";

const MODIFIED = "2026-12-01T00:33:57.000Z";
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
  it("starts align.yml once per file, for kinds that have audio and no timings", async () => {
    const { store, files } = memory();
    const dispatch = vi.fn(async () => {});
    expect(await requestAlignments(day, store, dispatch)).toEqual(["recitation"]);
    expect(dispatch).toHaveBeenCalledWith(day.date, "recitation");
    expect(files.get(requestedKey(day.date, "recitation"))).toBe(MODIFIED);

    expect(await requestAlignments(day, store, dispatch)).toEqual([]);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it("tries again next poll when GitHub refuses", async () => {
    const { store, files } = memory();
    const failing = vi.fn(async () => {
      throw new Error("GitHub answered 502");
    });
    await expect(requestAlignments(day, store, failing)).rejects.toThrow(/502/);
    expect(files.has(requestedKey(day.date, "recitation"))).toBe(false);
  });

  it("asks again when SGPC replaces the file, and not while an upload for it waits", async () => {
    const { store } = memory({
      [requestedKey(day.date, "recitation")]: "2026-12-01T00:10:00.000Z",
    });
    const dispatch = vi.fn(async () => {});
    expect(await requestAlignments(day, store, dispatch)).toEqual(["recitation"]);

    const waiting = memory({
      [timingsKey(day.date, "recitation")]: JSON.stringify({
        lastModified: "2026-12-01T00:33:57+00:00",
      }),
    });
    expect(await requestAlignments(day, waiting.store, dispatch)).toEqual([]);
  });

  it("leaves days that already have timings alone", async () => {
    const aligned: Day = {
      ...day,
      audio: { recitation: { ...day.audio.recitation!, lines: [{ verse: 0, start: 0, end: 1 }] } },
    };
    const dispatch = vi.fn(async () => {});
    expect(await requestAlignments(aligned, memory().store, dispatch)).toEqual([]);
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
