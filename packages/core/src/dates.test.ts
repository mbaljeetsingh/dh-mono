import { expect, it } from "vite-plus/test";

import {
  amritsarDate,
  datesByYear,
  isCalendarDate,
  monthDates,
  publishedLate,
  shiftDate,
} from "./dates.ts";

it("steps a date across months, years and a leap day", () => {
  expect(shiftDate("2026-12-01", -1)).toBe("2026-11-30");
  expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
  expect(shiftDate("2028-02-28", 1)).toBe("2028-02-29");
});

it("turns over at midnight in Amritsar, 18:30 UTC", () => {
  expect(amritsarDate(new Date("2026-11-30T18:29:59Z"))).toBe("2026-11-30");
  expect(amritsarDate(new Date("2026-11-30T18:30:00Z"))).toBe("2026-12-01");
});

it("takes only dates the calendar has", () => {
  expect(isCalendarDate("2024-02-29")).toBe(true);
  for (const d of [
    "2025-02-29",
    "2026-02-30",
    "2026-11-31",
    "2026-12-00",
    "2026-13-01",
    "2026-1-01",
  ])
    expect(isCalendarDate(d)).toBe(false);
});

it("counts a day out after 07:00 in Amritsar, on its date or later, as late", () => {
  expect(publishedLate({ date: "2026-12-09", publishedAt: "2026-12-09T00:18:56.265Z" })).toBe(
    false,
  ); // 05:48 IST
  expect(publishedLate({ date: "2026-12-08", publishedAt: "2026-12-08T04:10:58.355Z" })).toBe(true); // 09:40 IST
  expect(publishedLate({ date: "2026-12-08", publishedAt: "2026-12-08T01:30:00Z" })).toBe(true); // 07:00 IST
  expect(publishedLate({ date: "2026-12-08", publishedAt: "2026-12-08T01:29:59Z" })).toBe(false);
  expect(publishedLate({ date: "2026-12-08" })).toBe(false);
});

it("lists a month's dates newest first, none past the newest day", () => {
  expect(monthDates("2026-12", "2026-12-03")).toEqual(["2026-12-03", "2026-12-02", "2026-12-01"]);
  const february = monthDates("2024-02", "2026-12-03");
  expect([february[0], february.length]).toEqual(["2024-02-29", 29]);
});

it("groups dates by year, in their order", () => {
  expect(datesByYear(["2026-12-11", "2026-04-01", "2025-10-03"])).toEqual([
    { year: "2026", dates: ["2026-12-11", "2026-04-01"] },
    { year: "2025", dates: ["2025-10-03"] },
  ]);
  expect(datesByYear([])).toEqual([]);
});
