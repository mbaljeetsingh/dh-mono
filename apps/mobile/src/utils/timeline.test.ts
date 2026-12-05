import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { describe, expect, it } from "vite-plus/test";

import { chapterAt, clock, entryIndexAt, nextLineStart, previousLineStart } from "./timeline.ts";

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

it("formats a clock", () => {
  expect(clock(42)).toBe("0:42");
  expect(clock(404)).toBe("6:44");
  expect(clock(3723)).toBe("1:02:03");
  expect(clock(Number.NaN)).toBe("0:00");
});
