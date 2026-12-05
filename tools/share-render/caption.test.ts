import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { parseDay } from "@dh/core";
import { expect, it } from "vite-plus/test";
import { caption, captionTitle } from "./caption.ts";

const fixture = createRequire(import.meta.url).resolve("@dh/core/fixtures/day-2026-12-01.json");
const day = parseDay(JSON.parse(readFileSync(fixture, "utf8")));

it("gives the date, the Ang, and the whole Rahao with its credited translation", () => {
  const text = caption(day, "facebook");
  expect(text.startsWith(captionTitle(day))).toBe(true);
  expect(text).toMatch(/Tuesday,? 1 December 2026 · Ang 623/);
  const [first, second] = [day.verses[5]!, day.verses[6]!];
  expect(second.gurmukhi).toContain("ਰਹਾਉ");
  expect(text).toContain(
    `\n\n${first.gurmukhi}\n${second.gurmukhi}\n${first.translations.en!.text} ${second.translations.en!.text.replace(/ \|\|.*/, "")}\n\n`,
  );
});

it("links the day on Facebook, and gives it to copy on Instagram", () => {
  expect(caption(day, "facebook")).toContain("https://hukamnama.app/2026-12-01");
  expect(caption(day, "instagram")).toContain("hukamnama.app/2026-12-01 (link in bio)");
  expect(caption(day, "instagram")).not.toContain("https://");
});

it("uses the whole first pada when there is no Rahao", () => {
  const verses = day.verses.filter((v) => !v.gurmukhi.includes("ਰਹਾਉ"));
  const end = verses.findIndex((v) => /॥੧॥\s*$/.test(v.gurmukhi));
  const pada = verses.slice(1, end + 1).map((v) => v.gurmukhi);
  expect(pada.length).toBeGreaterThan(1);
  expect(caption({ ...day, verses }, "facebook")).toContain(`\n\n${pada.join("\n")}\n`);
});
