import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { describe, expect, it } from "vite-plus/test";

import {
  audioTimingsMatch,
  chapterAt,
  clock,
  entryIndexAt,
  nextLineStart,
  previousLineStart,
  tickFractions,
} from "./timeline.ts";

const day = parseDay(fixture);
const recitation = day.audio.recitation!;
const katha = day.audio.katha!;
const lines = recitation.lines!;

describe("skipping lines", () => {
  it("goes to the next timing entry by time, through repeated verses", () => {
    // 68–80 is verse 4, then the reader goes back to verse 1 at 80.
    expect(nextLineStart(lines, 70)).toBe(80);
    // From the second reading of verse 4 (112–122), next is the Rahao at 124.
    expect(nextLineStart(lines, 115)).toBe(124);
  });

  it("doesn't stay on a line when already at its start", () => {
    expect(nextLineStart(lines, 80)).toBe(90);
  });

  it("is null after the last line", () => {
    expect(nextLineStart(lines, 410)).toBeNull();
  });

  it("restarts the current line once it has played a while, else goes back one", () => {
    expect(previousLineStart(lines, 75)).toBe(68);
    expect(previousLineStart(lines, 69)).toBe(58);
  });

  it("is null before the first line and holds at the first", () => {
    expect(previousLineStart(lines, 5)).toBeNull();
    expect(previousLineStart(lines, 19)).toBe(18);
  });

  it("finds the entry at a time", () => {
    expect(entryIndexAt(lines, 0)).toBe(-1);
    expect(entryIndexAt(lines, 18)).toBe(0);
    expect(entryIndexAt(lines, 81)).toBe(5);
  });
});

describe("Katha chapters", () => {
  it("is the last chapter to start", () => {
    expect(chapterAt(katha.chapters!, 4)).toBeNull();
    expect(chapterAt(katha.chapters!, 20)?.verse).toBe(1);
  });
});

describe("ticks", () => {
  it("places each start once, as a fraction", () => {
    expect(tickFractions([0, 50, 50, 100, 150], 100)).toEqual([0, 0.5, 1]);
    expect(tickFractions([10], 0)).toEqual([]);
  });
});

describe("audioTimingsMatch", () => {
  it("trusts recitation lines only for the same file", () => {
    expect(audioTimingsMatch(recitation, "Tue, 01 Dec 2026 00:33:57 GMT")).toBe(true);
    expect(audioTimingsMatch(recitation, "Wed, 02 Dec 2026 00:23:48 GMT")).toBe(false);
    expect(audioTimingsMatch(recitation, null)).toBe(false);
  });

  it("applies the same rule to Katha chapters, which have no lines", () => {
    expect(audioTimingsMatch(katha, "Tue, 01 Dec 2026 03:57:05 GMT")).toBe(true);
    expect(audioTimingsMatch(katha, "Wed, 02 Dec 2026 03:47:00 GMT")).toBe(false);
    expect(audioTimingsMatch({ url: katha.url }, "Tue, 01 Dec 2026 03:57:05 GMT")).toBe(false);
  });
});

it("formats a clock", () => {
  expect(clock(42)).toBe("0:42");
  expect(clock(404)).toBe("6:44");
  expect(clock(3723)).toBe("1:02:03");
  expect(clock(Number.NaN)).toBe("0:00");
});
