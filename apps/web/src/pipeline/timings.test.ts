import { type Day, parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { describe, expect, it } from "vite-plus/test";

import { AUDIO_URLS, mergeTimings, timingsProblems } from "./timings.ts";

const base: Day = { ...parseDay(fixture), audio: {} };
const DATE = base.date;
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

  it("rejects audio from another Amritsar date", () => {
    // 19:00 UTC on 1 Dec is 00:30 on 2 Dec in Amritsar.
    const late = { ...upload, lastModified: "2026-12-01T19:00:00Z" };
    expect(timingsProblems(DATE, "recitation", late)).toEqual([
      "audio is from 2026-12-02, not 2026-12-01",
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
      "url is not SGPC's katha file",
      "lastModified is required",
      "katha needs chapters",
    ]);
  });

  it("reports schema errors", () => {
    expect(timingsProblems(DATE, "recitation", { url: "nope" }).length).toBeGreaterThan(0);
  });
});
