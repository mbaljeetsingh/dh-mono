import { readFileSync } from "node:fs";
import { expect, it } from "vite-plus/test";

import { cueFor, dayUrl, parseDay, parseDaySearch, shareContent } from "./index.ts";

const day = parseDay(
  JSON.parse(readFileSync(new URL("../fixtures/day-2026-12-01.json", import.meta.url), "utf8")),
);

it("shares the day by its whole Rahao", () => {
  const { title, text, url } = shareContent(day);
  expect(title).toBe("Hukamnama, Tue, 1 Dec 2026 · Ang 623");
  expect(text).toContain("ਰਹਾਉ");
  expect(url).toBe("https://hukamnama.app/2026-12-01");
});

it("shares a line with a link that opens that line", () => {
  const { text, url } = shareContent(day, { line: 6 }, 5);
  expect(text).toContain(day.verses[5]!.gurmukhi);
  expect(text).toContain(day.verses[5]!.translations.en!.text);
  const search = parseDaySearch(Object.fromEntries(new URL(url).searchParams));
  expect(cueFor(day, search)?.verse).toBe(5);
});

it("links to a moment", () => {
  expect(dayUrl("2026-12-01", { t: 124.7, audio: "katha" })).toBe(
    "https://hukamnama.app/2026-12-01?t=124&audio=katha",
  );
});
