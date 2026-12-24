import type { KathaPlace } from "@dh/core";
import { expect, it } from "vite-plus/test";

import { nextUp } from "./next-up.ts";

const place = (date: string): KathaPlace => ({
  date,
  at: 1502,
  duration: 3545,
  lastModified: "Wed, 23 Dec 2026 04:01:10 GMT",
});
const today = "2026-12-23";

it("offers today's unfinished Katha, whatever else is waiting", () => {
  const places = [place("2026-12-22"), place(today)];
  expect(nextUp(today, { places, heard: "" })?.date).toBe(today);
});

it("offers an earlier Katha only once today's Hukamnama has been heard", () => {
  const places = [place("2026-12-22"), place("2026-12-20")];
  expect(nextUp(today, { places, heard: "2026-12-22" })).toBeNull();
  expect(nextUp(today, { places, heard: today })?.date).toBe("2026-12-22");
});

it("lets a Katha go after a week", () => {
  expect(nextUp(today, { places: [place("2026-12-16")], heard: today })?.date).toBe("2026-12-16");
  expect(nextUp(today, { places: [place("2026-12-15")], heard: today })).toBeNull();
  expect(nextUp(today, { places: [], heard: today })).toBeNull();
});
