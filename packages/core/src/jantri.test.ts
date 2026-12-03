import { expect, it } from "vite-plus/test";

import {
  JANTRIS,
  nanakshahiToDate,
  OBSERVANCE_KINDS,
  OBSERVANCES,
  observancesBetween,
  observancesOn,
} from "./jantri.ts";

it("puts each Masya and Puranmashi on the English date the Jantri prints beside it", () => {
  // The one check a hand copy can't fake: the month's start plus the Nanakshahi day has
  // to land on the date SGPC printed.
  for (const j of JANTRIS)
    for (const m of j.months)
      for (const x of [...m.masya, ...m.puranmashi])
        expect(`${j.samvat} ${m.en} ${x.day}: ${nanakshahiToDate(m.start, x.day)}`).toBe(
          `${j.samvat} ${m.en} ${x.day}: ${x.date}`,
        );
});

it("has twelve months a year, each 29 to 32 days, with no gap between years", () => {
  const months = JANTRIS.flatMap((j) => {
    expect(j.months).toHaveLength(12);
    return j.months;
  });
  for (let i = 1; i < months.length; i++) {
    const days = (Date.parse(months[i]!.start) - Date.parse(months[i - 1]!.start)) / 86_400_000;
    expect(days, `${months[i - 1]!.en} ${months[i - 1]!.start}`).toBeGreaterThanOrEqual(29);
    expect(days).toBeLessThanOrEqual(32);
  }
});

it("only uses known kinds and days that exist in a month", () => {
  for (const j of JANTRIS)
    for (const m of j.months)
      for (const d of m.days) {
        expect(OBSERVANCE_KINDS).toContain(d.kind);
        expect(d.day).toBeGreaterThanOrEqual(1);
        expect(d.day).toBeLessThanOrEqual(32);
        expect(d.pa && d.en).toBeTruthy();
      }
});

it("finds the day's observances, a Jor Mela on each of its days", () => {
  expect(observancesOn("2026-11-24").map((o) => o.en)).toEqual([
    "Puranmashi",
    "Parkash Gurpurab of Sri Guru Nanak Dev Ji",
  ]);
  expect(observancesOn("2026-12-16")[0]).toMatchObject({ kind: "sangrand", en: "Poh Sangrand" });
  expect(observancesOn("2026-10-08").map((o) => o.en)).toContain(
    "Jor Mela, Beed Baba Buddha Ji (Thatha)",
  );
  expect(observancesOn("2027-01-15")[0]).toMatchObject({ kind: "gurpurab", nanakshahi: "੨ ਮਾਘ" });
});

it("lists a month in date order", () => {
  const dec = observancesBetween("2026-12-01", "2026-12-31");
  expect(dec.map((o) => o.date)).toEqual(dec.map((o) => o.date).toSorted());
  expect(dec.some((o) => o.en === "Shaheedi of the younger Sahibzade and Mata Gujri Ji")).toBe(
    true,
  );
  expect(OBSERVANCES.length).toBeGreaterThan(150);
});
