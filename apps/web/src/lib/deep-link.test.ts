import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { expect, it } from "vite-plus/test";

import { cueFor, parseDaySearch, searchString } from "./deep-link.ts";

const day = parseDay(fixture);

it("keeps valid parameters and drops the rest", () => {
  expect(parseDaySearch({ t: "124", line: "6", audio: "katha" })).toEqual({
    t: 124,
    line: 6,
    audio: "katha",
  });
  expect(parseDaySearch({ t: "-1", line: "0", audio: "kirtan" })).toEqual({});
  expect(parseDaySearch({ t: "abc", line: "2.5" })).toEqual({});
});

it("cues a line at its first reading", () => {
  const first = day.audio.recitation!.lines!.find((l) => l.verse === 5)!.start;
  expect(cueFor(day, { line: 6 })).toEqual({ kind: "recitation", at: first, verse: 5 });
});

it("cues a moment, and a Katha moment", () => {
  expect(cueFor(day, { t: 124 })).toEqual({ kind: "recitation", at: 124, verse: null });
  expect(cueFor(day, { t: 1388, audio: "katha" })).toEqual({
    kind: "katha",
    at: 1388,
    verse: null,
  });
});

it("ignores a line past the end, and an empty search", () => {
  expect(cueFor(day, { line: 99 })).toBeNull();
  expect(cueFor(day, {})).toBeNull();
});

it("writes links back", () => {
  expect(searchString({ t: 124.6 })).toBe("?t=124");
  expect(searchString({ line: 6 })).toBe("?line=6");
  expect(searchString({ t: 60, audio: "katha" })).toBe("?t=60&audio=katha");
  expect(searchString({})).toBe("");
});
