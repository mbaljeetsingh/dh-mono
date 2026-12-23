import { describe, expect, it } from "vite-plus/test";

import { FIXTURE_DAYS } from "./days.ts";
import {
  addMonths,
  isoMonth,
  monthGrid,
  monthOf,
  monthRows,
  monthTitle,
  observancesInMonth,
  observancesOn,
} from "./calendar.ts";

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
  it("reads SGPC's Jantri, a Jor Mela on each of its days", () => {
    expect(observancesOn("2026-12-16").map((o) => o.kind)).toEqual(["sangrand"]);
    expect(observancesOn("2026-11-24").map((o) => o.kind)).toEqual(["puranmashi", "gurpurab"]);
    expect(observancesOn("2026-10-08").some((o) => o.en.includes("Beed Baba Buddha"))).toBe(true);
  });

  it("lists a month's days in date order, none from the months either side", () => {
    const dec = observancesInMonth({ year: 2026, month: 12 });
    expect(dec.length).toBeGreaterThan(0);
    expect(dec.every((o) => (o.until ?? o.date) >= "2026-12-01" && o.date <= "2026-12-31")).toBe(
      true,
    );
    const dates = dec.map((o) => o.date);
    expect(dates).toEqual([...dates].sort());
    expect(dates).toContain("2026-12-16");
  });
});

describe("monthRows", () => {
  const DEC = { year: 2026, month: 12 };
  const held = Object.fromEntries(FIXTURE_DAYS.map((d) => [d.date, d]));
  const listed = {
    date: "2026-12-03",
    line: "ਜਨ ਕਉ ਨਾਮੁ ਵਡਾਈ ਸੋਭ ॥",
    ang: 680,
    raag: "",
    writer: "",
  };

  it("lists every day up to today, newest first, from the site's list and the phone", () => {
    expect(isoMonth(DEC)).toBe("2026-12");
    const rows = monthRows(DEC, "2026-12-04", [listed], held);
    expect(rows.map((r) => [r.date, r.day?.ang])).toEqual([
      ["2026-12-04", undefined],
      ["2026-12-03", 680],
      ["2026-12-02", held["2026-12-02"]!.shabad.ang],
      ["2026-12-01", 623],
    ]);
  });

  it("names a day by its Gurpurab, or its moon", () => {
    const label = (date: string) =>
      monthRows(DEC, "2026-12-23", [], {}).find((r) => r.date === date)?.label?.text;
    expect(label("2026-12-08")).toBe("Masya");
    expect(label("2026-12-16")).toBe("Poh Sangrand");
    expect(label("2026-12-15")).toBeUndefined();
  });
});
