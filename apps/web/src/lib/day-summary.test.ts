import { parseDay } from "@dh/core";
import dec01 from "@dh/core/fixtures/day-2026-12-01.json";
import { expect, it } from "vite-plus/test";

import { summary } from "./day-summary.ts";

const day = parseDay(dec01);

it("leads with the first Rahao line", () => {
  const line = summary(day).line!;
  const at = day.verses.findIndex((v) => v.gurmukhi === line);
  // The Rahao pair ends on the verse marked ਰਹਾਉ, at or after the line shown.
  expect(day.verses.slice(at, at + 2).some((v) => v.gurmukhi.includes("ਰਹਾਉ"))).toBe(true);
});

it("falls back to the first line after the heading", () => {
  const plain = { ...day, verses: day.verses.filter((v) => !v.gurmukhi.includes("ਰਹਾਉ")) };
  expect(summary(plain).line).toBe(day.verses[1]!.gurmukhi);
});

it("skips a long heading and the ੴ line", () => {
  const verses = [
    { ...day.verses[0]!, gurmukhi: "ਧਨਾਸਰੀ ਛੰਤ ਮਹਲਾ ੪ ਘਰੁ ੧" },
    { ...day.verses[0]!, gurmukhi: "ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ ॥" },
    { ...day.verses[0]!, gurmukhi: "ਹਰਿ ਜੀਉ ਕ੍ਰਿਪਾ ਕਰੇ ਤਾ ਨਾਮੁ ਧਿਆਈਐ ਜੀਉ ॥" },
  ];
  expect(summary({ ...day, verses }).line).toBe("ਹਰਿ ਜੀਉ ਕ੍ਰਿਪਾ ਕਰੇ ਤਾ ਨਾਮੁ ਧਿਆਈਐ ਜੀਉ ॥");
});
