import type { BaniDbHukamnama } from "@dh/core";
import banidb from "@dh/core/fixtures/banidb-2026-12-01.json" with { type: "json" };
import { expect, it } from "vite-plus/test";

import { randomDay } from "./random-shabad.ts";

// `/v2/random` answers with one shabad in the shape of a Hukamnama's shabads.
const random = (banidb as unknown as BaniDbHukamnama).shabads[0]!;

it("maps a random shabad through core, dated today, with no audio", () => {
  const day = randomDay(random, "2026-12-02");
  expect(day.date).toBe("2026-12-02");
  expect(day.shabad.ang).toBe(623);
  expect(day.verses.length).toBe(random.verses.length);
  expect(day.audio).toEqual({});
});

it("accepts a shabad with no writer", () => {
  const anonymous = {
    ...random,
    shabadInfo: { ...random.shabadInfo, writer: null },
  } as unknown as typeof random;
  expect(randomDay(anonymous, "2026-12-02").shabad.writer.english).toBe("");
});
