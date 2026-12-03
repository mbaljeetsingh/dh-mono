import { expect, it } from "vite-plus/test";

import { onThisDayDates } from "./on-this-day.ts";

it("lists the same date in every earlier year, newest first, back to 2002", () => {
  const dates = onThisDayDates("2026-12-03");
  expect(dates).toHaveLength(24);
  expect(dates[0]).toBe("2025-12-03");
  expect(dates.at(-1)).toBe("2002-12-03");
});

it("keeps 29 Feb only in leap years", () => {
  expect(onThisDayDates("2028-02-29")).toEqual([
    "2024-02-29",
    "2020-02-29",
    "2016-02-29",
    "2012-02-29",
    "2008-02-29",
    "2004-02-29",
  ]);
});

it("has nothing before the archive's first year", () => {
  expect(onThisDayDates("2002-06-01")).toEqual([]);
});
