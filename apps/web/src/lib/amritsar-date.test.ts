import { expect, it } from "vite-plus/test";

import { amritsarDate } from "./amritsar-date.ts";

it("rolls over at midnight IST, 18:30 UTC", () => {
  expect(amritsarDate(new Date("2026-11-30T18:29:59Z"))).toBe("2026-11-30");
  expect(amritsarDate(new Date("2026-11-30T18:30:00Z"))).toBe("2026-12-01");
});
