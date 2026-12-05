import { expect, it } from "vite-plus/test";

import {
  chapterAt,
  explanationsOf,
  formatTime,
  heldVerseAt,
  readingsOf,
  skipPosition,
  skipStops,
  skipTarget,
  stops,
  timingIndexAt,
} from "./timeline.ts";

// The shape of 2 Dec's recitation: verses 1 and 2 are read twice.
const lines = [
  { verse: 0, start: 22.95, end: 41 },
  { verse: 1, start: 41, end: 61.95 },
  { verse: 2, start: 61.95, end: 83.7 },
  { verse: 1, start: 83.7, end: 104.9 },
  { verse: 2, start: 104.9, end: 126.55 },
  { verse: 3, start: 130, end: 138.45 },
];

it("formats minutes and hours", () => {
  expect(formatTime(0)).toBe("0:00");
  expect(formatTime(65.9)).toBe("1:05");
  expect(formatTime(3723)).toBe("1:02:03");
  expect(formatTime(-3)).toBe("0:00");
  expect(formatTime(Number.NaN)).toBe("0:00");
});

it("holds the last line through a pause, and shows nothing before the first", () => {
  expect(heldVerseAt(lines, 10)).toBeNull();
  expect(heldVerseAt(lines, 50)).toBe(1);
  expect(heldVerseAt(lines, 128)).toBe(2);
  expect(heldVerseAt(lines, 900)).toBe(3);
  expect(timingIndexAt(lines, 90)).toBe(3);
  expect(timingIndexAt(lines, 1)).toBe(-1);
});

it("skips by time, so a repeated verse is visited again", () => {
  const s = stops(lines);
  expect(skipTarget(s, 70, 1)).toBe(83.7);
  expect(skipTarget(s, 83.7, 1)).toBe(104.9);
  expect(skipTarget(s, 130, 1)).toBeNull();
  // Well into a line: back to its start. Just after a start: the line before.
  expect(skipTarget(s, 70, -1)).toBe(61.95);
  expect(skipTarget(s, 62.5, -1)).toBe(41);
  expect(skipTarget(s, 5, -1)).toBe(0);
  // Back from just into the first line: the very start, the opening announcement.
  expect(skipTarget(s, 23.5, -1)).toBe(0);
});

it("doesn't stick on a line when a seek lands just short of it", () => {
  const s = stops(lines);
  expect(skipTarget(s, 83.6, 1)).toBe(104.9);
  expect(skipTarget(s, 83.6, -1)).toBe(61.95);
});

it("moves 15 s with no stops, and on from the last one", () => {
  const s = stops(lines);
  expect(skipPosition(s, 70, 1)).toBe(83.7);
  expect(skipPosition(s, 200, 1)).toBe(215);
  expect(skipPosition([], 100, -1)).toBe(85);
  expect(skipPosition([], 5, -1)).toBe(0);
});

it("stops at lines, else chapters, else nowhere", () => {
  expect(skipStops({ lines })[0]).toBe(22.95);
  expect(skipStops({ chapters: [{ start: 400 }, { start: 9 }] })).toEqual([9, 400]);
  expect(skipStops({})).toEqual([]);
});

it("dedupes and sorts stops", () => {
  expect(stops([{ start: 5 }, { start: 1 }, { start: 5 }])).toEqual([1, 5]);
});

it("finds the chapter running", () => {
  const chapters = [
    { start: 9.9, label: "Shabad read in full" },
    { start: 400.3, verse: 0 },
  ];
  expect(chapterAt(chapters, 3)).toBeNull();
  expect(chapterAt(chapters, 100)?.label).toBe("Shabad read in full");
  expect(chapterAt(chapters, 401)?.verse).toBe(0);
});

it("lists every reading and every explanation of a verse", () => {
  expect(readingsOf(lines, 1)).toEqual([41, 83.7]);
  expect(readingsOf([...lines, { verse: 3, start: 138.45, end: 140 }], 3)).toEqual([130]);
  expect(
    explanationsOf([{ start: 8, verse: 4 }, { start: 30 }, { start: 90, verse: 4 }], 4),
  ).toEqual([8, 90]);
});
