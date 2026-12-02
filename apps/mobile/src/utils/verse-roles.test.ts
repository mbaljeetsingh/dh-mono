import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { expect, it } from "vite-plus/test";

import { isHeading, rahaoVerses } from "./verse-roles.ts";

const day = parseDay(fixture);

it("finds the heading line", () => {
  expect(isHeading(day.verses, 0)).toBe(true);
  expect(isHeading(day.verses, 1)).toBe(false);
});

it("finds both lines of the Rahao", () => {
  expect([...rahaoVerses(day.verses)]).toEqual([6, 5]);
});
