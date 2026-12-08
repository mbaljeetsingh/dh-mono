import { type Day, parseDay, sgpcAudioUrl } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { describe, expect, it } from "vite-plus/test";

import { mergeTimings, textOf, timingsProblems } from "./timings.ts";

const base: Day = { ...parseDay(fixture), audio: {} };
const DATE = base.date;
const AUDIO_URLS = {
  recitation: sgpcAudioUrl(DATE, "recitation"),
  katha: sgpcAudioUrl(DATE, "katha"),
};
const MODIFIED = "2026-12-01T00:33:57.000Z";
const withRecitation: Day = {
  ...base,
  audio: { recitation: { url: AUDIO_URLS.recitation, lastModified: MODIFIED } },
};
const upload = {
  url: AUDIO_URLS.recitation,
  lastModified: "2026-12-01T00:33:57+00:00",
  durationSec: 400,
  lines: [{ verse: 0, start: 1, end: 5 }],
};

describe("mergeTimings", () => {
  it("merges an upload whose lastModified is the day's, as the same instant in any spelling", () => {
    const { day, outcomes } = mergeTimings(withRecitation, { recitation: upload });
    expect(outcomes).toEqual({ recitation: "merged" });
    expect(day.audio.recitation).toEqual({ ...upload, lastModified: MODIFIED });
  });

  it("calls an identical merge current", () => {
    const once = mergeTimings(withRecitation, { recitation: upload }).day;
    expect(mergeTimings(once, { recitation: upload }).outcomes).toEqual({ recitation: "current" });
  });

  it("ignores a stale upload and keeps the day as it was", () => {
    const stale = { ...upload, lastModified: "2026-11-30T00:40:00Z" };
    const { day, outcomes } = mergeTimings(withRecitation, { recitation: stale });
    expect(outcomes).toEqual({ recitation: "stale" });
    expect(day).toEqual(withRecitation);
  });

  it("ignores an upload for another URL", () => {
    const other = { ...upload, url: AUDIO_URLS.katha };
    expect(mergeTimings(withRecitation, { recitation: other }).outcomes).toEqual({
      recitation: "stale",
    });
  });

  it("merges only an upload made from the day's own text", () => {
    const own = { ...upload, text: textOf(withRecitation) };
    const { day, outcomes } = mergeTimings(withRecitation, { recitation: own });
    expect(outcomes).toEqual({ recitation: "merged" });
    // The text says which upload it is; the day doesn't keep it.
    expect(day.audio.recitation).toEqual({ ...upload, lastModified: MODIFIED });

    // Made before the day's text changed (BaniDB's shabads, then SGPC's): never merged.
    const before = { ...upload, text: textOf({ verses: withRecitation.verses.slice(1) }) };
    expect(mergeTimings(withRecitation, { recitation: before })).toEqual({
      day: withRecitation,
      outcomes: { recitation: "other-text" },
    });
  });

  it("waits when the day has no recording of that kind yet", () => {
    const { day, outcomes } = mergeTimings(base, { recitation: upload });
    expect(outcomes).toEqual({ recitation: "waiting" });
    expect(day).toEqual(base);
  });

  it("refuses lines for verses the day does not have", () => {
    const bad = { ...upload, lines: [{ verse: base.verses.length, start: 1, end: 2 }] };
    expect(mergeTimings(withRecitation, { recitation: bad }).outcomes).toEqual({
      recitation: "invalid",
    });
  });
});

describe("timingsProblems", () => {
  it("accepts the aligner's output for its own date", () => {
    expect(timingsProblems(DATE, "recitation", upload)).toEqual([]);
  });

  it("accepts a day's file that SGPC uploaded again on a later date", () => {
    // 15 Jun 2025's recitation carries a Last-Modified of 19 Jun.
    const reuploaded = { ...upload, lastModified: "2026-12-05T09:52:10Z" };
    expect(timingsProblems(DATE, "recitation", reuploaded)).toEqual([]);
  });

  it("rejects another date's file", () => {
    const other = { ...upload, url: sgpcAudioUrl("2026-11-30", "recitation") };
    expect(timingsProblems(DATE, "recitation", other)).toEqual([
      "url is not SGPC's recitation file for 2026-12-01",
    ]);
  });

  it("rejects overlapping lines, which verseAt cannot search", () => {
    const lines = [
      { verse: 0, start: 1, end: 5 },
      { verse: 1, start: 4, end: 8 },
    ];
    expect(timingsProblems(DATE, "recitation", { ...upload, lines })).toContain(
      "line 0 overlaps the next",
    );
  });

  it("rejects the wrong file, missing lastModified, and katha without chapters", () => {
    const { lastModified: _, ...noDate } = upload;
    expect(timingsProblems(DATE, "katha", noDate)).toEqual([
      "url is not SGPC's katha file for 2026-12-01",
      "lastModified is required",
      "katha needs chapters",
    ]);
  });

  it("reports schema errors", () => {
    expect(timingsProblems(DATE, "recitation", { url: "nope" }).length).toBeGreaterThan(0);
  });
});
