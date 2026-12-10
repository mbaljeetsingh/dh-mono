/**
 * Properties of the lit line and the skip buttons, against plain linear scans. `verseAt` and
 * `timingIndexAt` are binary searches that silently depend on sorted, non-overlapping lines
 * (what `timingsProblems` in apps/web enforces on every upload); a slip there lights the
 * wrong line with no error anywhere.
 */
import fc from "fast-check";
import { expect, it } from "vite-plus/test";

import type { LineTiming } from "./day.ts";
import { verseAt } from "./read-along.ts";
import { heldVerseAt, skipPosition, stops, timingIndexAt } from "./timeline.ts";

// Fixed seed in CI; FC_RUNS=5000 for a deep random run (fast-check prints the seed and counterexample on failure).
const deep = Number(process.env.FC_RUNS) || 0;
const fcParams = deep ? { numRuns: deep } : { seed: 1209, numRuns: 300 };

const cs = (n: number) => n / 100; // centiseconds, so boundaries are exact

/** Sorted lines that never overlap (a gap of 0 is two lines back to back), with repeats. */
const lines = (minDuration = 1) =>
  fc
    .array(
      fc.record({
        gap: fc.integer({ min: 0, max: 500 }),
        duration: fc.integer({ min: minDuration, max: 2000 }),
        verse: fc.integer({ min: 0, max: 6 }),
      }),
      { maxLength: 12 },
    )
    .map((parts) => {
      let at = 0;
      return parts.map(({ gap, duration, verse }): LineTiming => {
        const start = at + gap;
        at = start + duration;
        return { verse, start: cs(start), end: cs(at) };
      });
    });

/** Times to look at: anywhere, and exactly on and either side of every boundary. */
const timesFor = (ls: readonly { start: number; end?: number }[]) => {
  const edges = ls.flatMap((l) => [l.start, l.end ?? l.start]);
  return fc.oneof(
    fc.integer({ min: -100, max: 40_000 }).map(cs),
    ...(edges.length
      ? [fc.constantFrom(...edges).chain((e) => fc.constantFrom(e - 0.01, e, e + 0.01))]
      : []),
  );
};
const withTime = <T extends { start: number; end?: number }>(arb: fc.Arbitrary<T[]>) =>
  arb.chain((ls) => fc.tuple(fc.constant(ls), timesFor(ls)));

const lastStarted = (entries: readonly { start: number }[], t: number) =>
  entries.findLastIndex((e) => e.start <= t);

it("verseAt is the line whose stretch holds t, or null", () => {
  fc.assert(
    fc.property(withTime(lines()), ([ls, t]) => {
      const oracle = ls.find((l) => l.start <= t && t < l.end)?.verse ?? null;
      expect(verseAt(ls, t)).toBe(oracle);
    }),
    fcParams,
  );
});

it("heldVerseAt keeps the line just read through a pause, and nothing before the first", () => {
  fc.assert(
    fc.property(withTime(lines()), ([ls, t]) => {
      const i = lastStarted(ls, t);
      expect(heldVerseAt(ls, t)).toBe(i < 0 ? null : ls[i]!.verse);
    }),
    fcParams,
  );
});

it("timingIndexAt is the last entry started, also when Katha chapters share a start", () => {
  const starts = fc.array(fc.integer({ min: 0, max: 300 }), { maxLength: 12 }).map((gaps) => {
    let at = 0;
    return gaps.map((gap) => ({ start: cs((at += gap)) }));
  });
  fc.assert(
    fc.property(withTime(starts), ([entries, t]) => {
      expect(timingIndexAt(entries, t)).toBe(lastStarted(entries, t));
    }),
    fcParams,
  );
});

it("next always moves forward and previous never does", () => {
  // Line starts at least half a second apart: a sung line is seconds long, and starts closer
  // than the seek slack (0.25 s) can't be told apart by a player anyway.
  fc.assert(
    fc.property(withTime(lines(50)), ([ls, t]) => {
      const at = Math.max(0, t);
      const starts = stops(ls);
      expect(skipPosition(starts, at, 1)).toBeGreaterThan(at);
      const back = skipPosition(starts, at, -1);
      expect(back).toBeLessThanOrEqual(at);
      expect(back).toBeGreaterThanOrEqual(0);
    }),
    fcParams,
  );
});
