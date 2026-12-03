/**
 * Builds fixtures/day-2026-12-01.json: the real BaniDB response for 1 Dec 2026
 * plus line timings from the first aligner probe on that day's SGPC audio.
 *
 * The probe was a raw pass (kp-mono's model, per-window best match), not the
 * finished aligner, so a few noisy stretches are dropped here by hand. Every
 * track starts from this file until the poll cron writes real days.
 *
 *   vpx packages/core/scripts/make-fixture.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  dayFromBaniDb,
  type BaniDbHukamnama,
  type Chapter,
  type LineTiming,
} from "../src/index.ts";

const dir = new URL("../fixtures/", import.meta.url);
const banidb = JSON.parse(
  readFileSync(new URL("banidb-2026-12-01.json", dir), "utf8"),
) as BaniDbHukamnama;
const probe = JSON.parse(readFileSync(new URL("probe-timings-2026-12-01.json", dir), "utf8")) as {
  huk: [number, number, number][];
  katha: [number, number, number][];
  hdur: number;
  kdur: number;
};

// Before 18s is the opening announcement; 28–34s and 364–370s are header
// words the raw pass matched to the wrong verse.
const noise = (s: number, e: number) =>
  s < 18 || (s === 28 && e === 34) || (s === 364 && e === 370);
const lines: LineTiming[] = probe.huk
  .filter(([s, e]) => !noise(s, e))
  .map(([start, end, verse]) => ({ verse, start, end }));

// Consecutive quotes of the same verse within 30s are one chapter.
const chapters: Chapter[] = [];
for (const [start, , verse] of probe.katha) {
  const last = chapters.at(-1);
  if (last && last.verse === verse && start - last.start < 30) continue;
  chapters.push({ start, verse });
}

const day = dayFromBaniDb(banidb, {
  publishedAt: "2026-12-01T00:01:00+00:00",
  audio: {
    recitation: {
      url: "https://hs.sgpc.net/hukamnamaaudio/SGPCNET011226.mp3",
      lastModified: "2026-12-01T00:33:57+00:00",
      durationSec: probe.hdur,
      lines,
    },
    katha: {
      url: "https://hs.sgpc.net/kathaaudio/katha011226.mp3",
      lastModified: "2026-12-01T03:56:59+00:00",
      durationSec: probe.kdur,
      chapters,
    },
  },
});

writeFileSync(new URL("day-2026-12-01.json", dir), JSON.stringify(day, null, 2) + "\n");
console.log(
  `${day.date}: ${day.verses.length} verses, ${lines.length} timed lines, ${chapters.length} katha chapters`,
);
