import { describe, expect, it } from "vite-plus/test";

import { addMonths, comingUp, monthGrid, monthOf, monthTitle, observancesOn } from "./calendar.ts";

describe("monthGrid", () => {
  it("lays December 2026 out Monday first", () => {
    const weeks = monthGrid({ year: 2026, month: 12 });
    // 1 Dec 2026 is a Tuesday.
    expect(weeks[0]).toEqual([
      null,
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(weeks.at(-1)).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      null,
      null,
      null,
    ]);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it("knows February's length", () => {
    const cells = monthGrid({ year: 2028, month: 2 }).flat().filter(Boolean);
    expect(cells).toHaveLength(29);
  });
});

describe("months", () => {
  it("steps across years", () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(monthOf("2026-12-02")).toEqual({ year: 2026, month: 12 });
    expect(monthTitle({ year: 2027, month: 1 })).toBe("January 2027");
  });
});

describe("observances", () => {
  it("marks single days and every day of a stretch", () => {
    expect(observancesOn("2026-12-16").map((o) => o.kind)).toEqual(["sangrand"]);
    expect(observancesOn("2026-12-23").map((o) => o.kind)).toEqual(["gurpurab"]);
    expect(observancesOn("2026-12-24").map((o) => o.kind)).toEqual(["gurpurab", "puranmashi"]);
    expect(observancesOn("2026-12-28")).toEqual([]);
  });

  it("lists what is coming up, including a stretch already under way", () => {
    expect(comingUp("2026-12-22", 2).map((o) => o.name)).toEqual([
      "Shaheedi of the Sahibzade",
      "Puranmashi",
    ]);
  });
});
