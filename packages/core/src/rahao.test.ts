import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";
import { isHeading, leadVerse, parseDay, rahaoVerses } from "./index.ts";

const { verses } = parseDay(
  JSON.parse(readFileSync(new URL("../fixtures/day-2026-12-01.json", import.meta.url), "utf8")),
);

it("finds the heading", () => {
  expect(isHeading(verses[0]!.gurmukhi)).toBe(true);
  expect(isHeading(verses[1]!.gurmukhi)).toBe(false);
});

it("takes both lines of the Rahao", () => {
  expect([...rahaoVerses(verses)].sort((a, b) => a - b)).toEqual([5, 6]);
});

it("leaves the heading and ੴ out of a Rahao that opens the shabad", () => {
  const opening = (...lines: string[]) => lines.map((gurmukhi) => ({ gurmukhi }));
  for (const verses of [
    // 1 June 2019.
    opening(
      "ਧਨਾਸਰੀ ਮਹਲਾ ੫ ਘਰੁ ੬",
      "ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ ॥",
      "ਸੁਨਹੁ ਸੰਤ ਪਿਆਰੇ ਬਿਨਉ ਹਮਾਰੇ ਜੀਉ ॥",
      "ਹਰਿ ਬਿਨੁ ਮੁਕਤਿ ਨ ਕਾਹੂ ਜੀਉ ॥ ਰਹਾਉ ॥",
    ),
    // 20 September 2020, under a longer heading.
    opening(
      "ਟੋਡੀ ਮਹਲਾ ੫ ਘਰੁ ੨ ਦੁਪਦੇ",
      "ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ ॥",
      "ਮਾਗਉ ਦਾਨੁ ਠਾਕੁਰ ਨਾਮ ॥",
      "ਅਵਰੁ ਕਛੂ ਮੇਰੈ ਸੰਗਿ ਨ ਚਾਲੈ ਮਿਲੈ ਕ੍ਰਿਪਾ ਗੁਣ ਗਾਮ ॥੧॥ ਰਹਾਉ ॥",
    ),
  ]) {
    expect([...rahaoVerses(verses)].sort((a, b) => a - b)).toEqual([2, 3]);
    expect(leadVerse(verses)).toBe(2);
  }
});
