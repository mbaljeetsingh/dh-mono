import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { expect, it } from "vite-plus/test";

import { dayShareText, dayUrl, lineShareText, SITE_ORIGIN } from "./share-text.ts";

const day = parseDay(fixture);

it("links to the day, with a line or a moment when given", () => {
  expect(dayUrl("2026-12-01")).toBe(`${SITE_ORIGIN}/2026-12-01`);
  expect(dayUrl("2026-12-01", { line: 5, t: 124.7 })).toBe(
    `${SITE_ORIGIN}/2026-12-01?line=5&t=124`,
  );
});

it("shares the day led by its Rahao line, with the source and the link", () => {
  const text = dayShareText(day);
  expect(text.split("\n")[0]).toBe("ਹੁਕਮਨਾਮਾ · Sri Darbar Sahib, Amritsar");
  expect(text).toContain("1 December 2026");
  expect(text).toContain(day.verses[5]!.gurmukhi);
  expect(text).toContain("Ang 623 · Raag Sorath · Guru Arjan Dev Ji");
  expect(text.endsWith(`${SITE_ORIGIN}/2026-12-01`)).toBe(true);
});

it("shares one line with a link that picks it out", () => {
  const text = lineShareText(day, 2);
  expect(text.startsWith(day.verses[2]!.gurmukhi)).toBe(true);
  expect(text.endsWith("?line=2")).toBe(true);
});

it("shares a Vaak without a date or a link", () => {
  const text = dayShareText(day, { vaak: true });
  expect(text).not.toContain("hukam.app");
  expect(text).not.toContain("December");
});
