import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { isHeading, parseDay, rahaoVerses } from "./index.ts";

const { verses } = parseDay(
  JSON.parse(readFileSync(new URL("../fixtures/day-2026-12-01.json", import.meta.url), "utf8")),
);

it("finds the heading", () => {
  expect(isHeading(verses[0]!.gurmukhi)).toBe(true);
  expect(isHeading(verses[1]!.gurmukhi)).toBe(false);
});

it("takes both lines of the Rahao", () => {
  expect([...rahaoVerses(verses)].sort((a, b) => a - b)).toEqual([5, 6]);
});
