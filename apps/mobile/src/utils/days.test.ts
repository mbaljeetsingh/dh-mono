import { expect, it } from "vite-plus/test";

import { listDays, loadDay, newestDay } from "./days.ts";

it("holds the fixture days, oldest first, each a checked Day", () => {
  expect(listDays()).toEqual(["2026-12-01", "2026-12-02"]);
  expect(newestDay().date).toBe("2026-12-02");
  expect(loadDay("2026-12-02")?.audio.recitation?.lines?.length).toBeGreaterThan(5);
  expect(loadDay("2026-12-02")?.audio.katha?.chapters?.length).toBeGreaterThan(5);
  expect(loadDay("2026-11-30")).toBeNull();
});
