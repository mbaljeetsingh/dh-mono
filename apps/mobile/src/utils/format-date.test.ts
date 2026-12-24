import { expect, it } from "vite-plus/test";

import { dayAndMonth, istTime, longDate, shortDate, titleDate, weekday } from "./format-date.ts";

it("reads the calendar date from its parts, whatever the phone's zone", () => {
  expect(shortDate("2026-12-01")).toBe("Tue, 1 Dec");
  expect(weekday("2026-12-01")).toBe("Tue");
  expect(dayAndMonth("2026-12-01")).toBe("1 Dec");
  expect(longDate("2026-12-01")).toBe("1 December 2026");
});

it("titles a day with its year only when that isn't this one", () => {
  expect(titleDate("2026-12-11", "2026-12-23")).toBe("Fri, 11 Dec");
  expect(titleDate("2025-05-30", "2026-12-23")).toBe("Fri, 30 May 2025");
});

it("gives the publish time in IST", () => {
  expect(istTime("2026-12-01T00:01:00+00:00")).toBe("5:31 AM IST");
  expect(istTime("2026-12-01T08:00:00Z")).toBe("1:30 PM IST");
});
