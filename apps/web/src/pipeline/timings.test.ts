import { type Day, parseDay, sgpcAudioUrl, verseAt } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { type Kind, mergeTimings, type MergeOutcome, textOf, timingsProblems } from "./timings.ts";

// Fixed seed in CI; FC_RUNS=5000 for a deep random run (fast-check prints the seed and counterexample on failure).
const deep = Number(process.env.FC_RUNS) || 0;
const fcParams = deep ? { numRuns: deep } : { seed: 1209, numRuns: 300 };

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

describe("properties", () => {
  const lineProblem = (p: string) => /^line \d+ /.test(p);
  // Sorted, positive, non-overlapping: what verseAt's binary search needs.
  const searchable = (ls: readonly { start: number; end: number }[]) =>
    ls.every((l, i) => l.end > l.start && (i === 0 || ls[i - 1]!.end <= l.start));

  // Mostly well-formed lines, nudged now and then into the shapes an aligner bug would give.
  const line = fc.record({
    verse: fc.integer({ min: 0, max: base.verses.length - 1 }),
    start: fc.integer({ min: 0, max: 60 }),
    end: fc.integer({ min: 0, max: 60 }),
  });
  const sorted = fc
    .array(fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 1, max: 5 })), {
      maxLength: 8,
    })
    .map((parts) => {
      let at = 0;
      return parts.map(([gap, length], verse) => {
        const start = at + gap;
        at = start + length;
        return { verse: verse % base.verses.length, start, end: at };
      });
    });
  const nudged = fc
    .tuple(sorted, fc.nat(), fc.integer({ min: -3, max: 3 }), fc.boolean())
    .map(([ls, i, by, atEnd]) => {
      if (!ls.length) return ls;
      const k = i % ls.length;
      return ls.map((l, j) =>
        j === k
          ? { ...l, [atEnd ? "end" : "start"]: Math.max(0, (atEnd ? l.end : l.start) + by) }
          : l,
      );
    });
  const anyLines = fc.oneof(sorted, nudged, fc.array(line, { maxLength: 6 }));

  it("an upload's lines pass exactly when verseAt can search them, and it then finds the right line", () => {
    fc.assert(
      fc.property(anyLines, fc.integer({ min: -1, max: 70 }), (lines, t) => {
        const problems = timingsProblems(DATE, "recitation", { ...upload, lines });
        const accepted = lines.length > 0 && !problems.some(lineProblem);
        expect(accepted).toBe(lines.length > 0 && searchable(lines));
        if (accepted) {
          const oracle = lines.find((l) => l.start <= t && t < l.end)?.verse ?? null;
          expect(verseAt(lines, t)).toBe(oracle);
        }
      }),
      fcParams,
    );
  });

  // Every combination of what can be wrong with an upload; the outcome must follow the order
  // the merge promises (no recording yet, another file, another text, unknown verses), and
  // nothing but a merge may change the day.
  it("merges only timings made from the day's own file and text, and only once", () => {
    const SAME = "2026-12-01T06:03:57+05:30"; // MODIFIED, spelled another way
    const kind = fc.constantFrom<Kind>("recitation", "katha");
    fc.assert(
      fc.property(
        kind,
        fc.record({
          hasRecording: fc.boolean(),
          rightUrl: fc.boolean(),
          sameFile: fc.boolean(),
          text: fc.constantFrom("none", "own", "other"),
          verseInRange: fc.boolean(),
        }),
        (k, c) => {
          const url = AUDIO_URLS[k];
          const day: Day = {
            ...base,
            audio: c.hasRecording ? { [k]: { url, lastModified: MODIFIED } } : {},
          };
          const verse = c.verseInRange ? base.verses.length - 1 : base.verses.length;
          const up = {
            url: c.rightUrl ? url : sgpcAudioUrl("2026-11-30", k),
            lastModified: c.sameFile ? SAME : "2026-12-02T00:00:00Z",
            ...(k === "recitation"
              ? { lines: [{ verse, start: 1, end: 2 }] }
              : { chapters: [{ verse, start: 1 }] }),
            ...(c.text === "own" && { text: textOf(day) }),
            ...(c.text === "other" && { text: textOf({ verses: day.verses.slice(1) }) }),
          };
          const expected: MergeOutcome = !c.hasRecording
            ? "waiting"
            : !c.rightUrl || !c.sameFile
              ? "stale"
              : c.text === "other"
                ? "other-text"
                : !c.verseInRange
                  ? "invalid"
                  : "merged";

          const once = mergeTimings(day, { [k]: up });
          expect(once.outcomes).toEqual({ [k]: expected });
          if (expected !== "merged") {
            expect(once.day).toEqual(day);
            return;
          }
          expect(parseDay(once.day)).toEqual(once.day);
          expect(once.day.audio[k]!.lastModified).toBe(MODIFIED);
          expect(mergeTimings(once.day, { [k]: up })).toEqual({
            day: once.day,
            outcomes: { [k]: "current" },
          });
        },
      ),
      fcParams,
    );
  });
});
