import { expect, it } from "vite-plus/test";

import dec01 from "../fixtures/day-2026-12-01.json" with { type: "json" };
import { parseDay } from "./day.ts";
import { daySummary, summaryDetail } from "./day-summary.ts";
import { leadVerse } from "./rahao.ts";

const day = parseDay(dec01);

it("shows a day by its first Rahao line", () => {
  expect(leadVerse(day.verses)).toBe(5);
  expect(daySummary(day)).toEqual({
    date: "2026-12-01",
    line: day.verses[5]!.gurmukhi,
    ang: 623,
    raag: "Raag Sorath",
    writer: "Guru Arjan Dev Ji",
  });
  expect(summaryDetail(daySummary(day))).toBe("Ang 623 · Sorath · Guru Arjan Dev Ji");
});

it("falls back to the first line after the heading", () => {
  expect(leadVerse(day.verses.filter((v) => !v.gurmukhi.includes("ਰਹਾਉ")))).toBe(1);
});

it("skips a long heading and the ੴ line", () => {
  const verses = [
    { gurmukhi: "ਧਨਾਸਰੀ ਛੰਤ ਮਹਲਾ ੪ ਘਰੁ ੧" },
    { gurmukhi: "ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ ॥" },
    { gurmukhi: "ਹਰਿ ਜੀਉ ਕ੍ਰਿਪਾ ਕਰੇ ਤਾ ਨਾਮੁ ਧਿਆਈਐ ਜੀਉ ॥" },
  ];
  expect(leadVerse(verses)).toBe(2);
  // Nothing but headings: the last of them, never nothing.
  expect(leadVerse(verses.slice(0, 2))).toBe(1);
});
