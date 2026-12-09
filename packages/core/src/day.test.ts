/**
 * Day files already written must keep parsing, unchanged. Installed apps keep every day they
 * fetched in MMKV, and R2 holds every day the poll and the archive ever wrote; a schema change
 * that rejects or silently drops part of an old file breaks those with no error until a reader
 * opens one. A breaking change bumps `version` (day.ts) instead.
 *
 * `api-day-*.json` are real /api/days responses, as served, kept byte for byte (make-fixture
 * never writes them). Append one when the shape gains something; never edit or delete one.
 */
import { readdirSync, readFileSync } from "node:fs";

import { expect, it } from "vite-plus/test";

import { parseDay } from "./day.ts";

const dir = new URL("../fixtures/", import.meta.url);
const recorded = readdirSync(dir).filter((f) => /^api-day-.+\.json$/.test(f));

it("has recorded days to check", () => {
  expect(recorded.length).toBeGreaterThan(0);
});

it.each(recorded)("%s still parses, with nothing dropped", (name) => {
  const json: unknown = JSON.parse(readFileSync(new URL(name, dir), "utf8"));
  expect(parseDay(json)).toEqual(json);
});
