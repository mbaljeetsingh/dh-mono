/**
 * The days this phone can open, and the way to get one.
 *
 * Until the poll cron writes real days to R2 (AGENTS.md), these are the
 * recorded fixtures. Every screen goes through `listDays` and `loadDay`, so
 * swapping in the network (and MMKV as its cache) touches this file alone.
 *
 * 2 Dec is assembled from the aligner's probe for that morning (the shabad,
 * and the recitation and Katha timings, read from tools/aligner/fixtures
 * rather than copied). Its timings were made from the files SGPC served on
 * 2 Dec, so read-along lights on the live URL that day and never after: the
 * 1 Dec fixture is the day that shows what happens when the file has moved on.
 * A core fixture for 2 Dec would let this stop reaching into tools/.
 */
import { parseDay, type Day } from "@dh/core";
import dec01 from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };

import dec02Shabad from "../../../../tools/aligner/fixtures/day-2026-12-02.json" with { type: "json" };
import dec02Katha from "../../../../tools/aligner/fixtures/katha-2026-12-02.json" with { type: "json" };
import dec02Recitation from "../../../../tools/aligner/fixtures/recitation-2026-12-02.json" with { type: "json" };

const DAYS: Day[] = [
  parseDay(dec01),
  parseDay({ ...dec02Shabad, audio: { recitation: dec02Recitation, katha: dec02Katha } }),
].sort((a, b) => a.date.localeCompare(b.date));

const BY_DATE = new Map(DAYS.map((d) => [d.date, d]));

/** Every date held, oldest first (YYYY-MM-DD). */
export function listDays(): string[] {
  return DAYS.map((d) => d.date);
}

/** The newest day held: what Today shows. */
export function newestDay(): Day {
  return DAYS[DAYS.length - 1]!;
}

export function loadDay(date: string): Day | null {
  return BY_DATE.get(date) ?? null;
}
