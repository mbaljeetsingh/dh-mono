import { expect, it } from "vite-plus/test";

import { sameDayEarlierYears } from "./on-this-day.ts";

it("picks the same date in earlier years, newest first", () => {
  const held = ["2023-12-01", "2026-12-01", "2025-12-01", "2026-11-30", "2027-12-01", "2024-12-02"];
  expect(sameDayEarlierYears("2026-12-01", held)).toEqual(["2025-12-01", "2023-12-01"]);
});

it("is empty when the archive has no earlier year", () => {
  expect(sameDayEarlierYears("2026-12-02", ["2026-12-01", "2026-12-02"])).toEqual([]);
});
