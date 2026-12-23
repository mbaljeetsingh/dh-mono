import { expect, it } from "vite-plus/test";

import {
  dayLabel,
  dayName,
  JANTRIS,
  moonOn,
  nanakshahiDate,
  nanakshahiMonths,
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

it("gives a day its Nanakshahi date, from the first Jantri held to the last", () => {
  expect(nanakshahiDate("2026-12-23")).toEqual({ pa: "੮ ਪੋਹ ੫੫੮", en: "8 Poh 558" });
  // The first and last day of a month.
  expect(nanakshahiDate("2026-12-15")?.en).toBe("30 Maghar 558");
  expect(nanakshahiDate("2026-12-16")?.en).toBe("1 Poh 558");
  // The new year.
  expect(nanakshahiDate("2026-03-13")?.en).toBe("30 Phagan 557");
  expect(nanakshahiDate("2026-03-14")?.en).toBe("1 Chet 558");
  // Outside the Jantris held: nothing, rather than a day counted on for ever.
  expect(nanakshahiDate("2025-03-13")).toBeNull();
  expect(nanakshahiDate("2025-03-14")?.en).toBe("1 Chet 557");
  expect(nanakshahiDate("2027-03-13")?.en).toBe("29 Phagan 558");
  expect(nanakshahiDate("2027-03-14")).toBeNull();
});

it("names the Nanakshahi months of a month", () => {
  expect(nanakshahiMonths("2026-12-01", "2026-12-31")).toEqual({
    pa: "ਮੱਘਰ – ਪੋਹ ੫੫੮",
    en: "Maghar – Poh 558",
  });
  expect(nanakshahiMonths("2026-03-01", "2026-03-31")?.en).toBe("Phagan 557 – Chet 558");
  expect(nanakshahiMonths("2025-03-01", "2025-03-31")?.en).toBe("Chet 557");
  expect(nanakshahiMonths("2027-03-01", "2027-03-31")?.en).toBe("Phagan 558");
  expect(nanakshahiMonths("2025-02-01", "2025-02-28")).toBeNull();
});

it("calls a day by one name, a Gurpurab or Sangrand first", () => {
  const name = (date: string) => dayName(date)?.text;
  expect(name("2026-12-23")).toBe(
    "Shaheedi of the elder Sahibzade and the other Shaheeds of Chamkaur Sahib",
  );
  expect(name("2026-12-22")).toBe("Parivar Vichhora at Sarsa Nangal and 1 more");
  expect(dayName("2026-12-14")).toEqual({
    kind: "gurpurab",
    text: "Shaheedi of Sri Guru Tegh Bahadur Sahib Ji and 2 more",
  });
  expect(dayName("2026-12-16")?.kind).toBe("sangrand");
  // An ordinary day, and one before the first Jantri held.
  expect(dayName("2026-12-15")).toBeNull();
  expect(dayName("2024-12-23")).toBeNull();
});

it("says Masya and Puranmashi beside the date, not as the day's name", () => {
  expect(dayName("2026-12-08")).toBeNull();
  expect(moonOn("2026-12-08")).toBe("Masya");
  expect(moonOn("2026-12-23")).toBe("Puranmashi");
  expect(moonOn("2026-12-22")).toBeNull();
  // In a list there is no date line to say it beside, so it's the label of a day with no name.
  expect(dayLabel("2026-12-08")).toEqual({ kind: "masya", text: "Masya" });
  expect(dayLabel("2026-12-23")).toEqual(dayName("2026-12-23"));
  expect(dayLabel("2026-12-15")).toBeNull();
});

it("lists a month in date order", () => {
  const dec = observancesBetween("2026-12-01", "2026-12-31");
  expect(dec.map((o) => o.date)).toEqual(dec.map((o) => o.date).toSorted());
  expect(dec.some((o) => o.en === "Shaheedi of the younger Sahibzade and Mata Gujri Ji")).toBe(
    true,
  );
  expect(OBSERVANCES.length).toBeGreaterThan(150);
});
