import { parseDay } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";
import { expect, it } from "vite-plus/test";

import { dayShare, lineShare, shabadText, whatsappUrl, withLink } from "./share.ts";

const day = parseDay(fixture);
const url = "https://dailyhukamnama.localhost/2026-12-01";

it("teases the page with its first line of Gurbani, not the heading", () => {
  const share = dayShare(day, url);
  expect(share.title).toBe("Hukamnama, Tuesday, 1 December 2026");
  expect(share.text).toContain("Ang 623");
  expect(share.text).toContain(day.verses[1]!.gurmukhi);
  expect(share.text).not.toContain(day.verses[0]!.gurmukhi);
});

it("shares a line with the translations shown, each with its source", () => {
  const share = lineShare(day, 5, { english: true, punjabi: false }, `${url}?line=6`);
  expect(share.text.startsWith(day.verses[5]!.gurmukhi)).toBe(true);
  expect(share.text).toContain(`${day.verses[5]!.translations.en!.text} (BaniDB)`);
  expect(share.text).not.toContain(day.verses[5]!.translations.pa!.text);
  expect(withLink(share).endsWith(`${url}?line=6`)).toBe(true);
});

it("copies the whole shabad", () => {
  const text = shabadText(day, { english: false, punjabi: false });
  for (const v of day.verses) expect(text).toContain(v.gurmukhi);
});

it("builds a WhatsApp link", () => {
  expect(whatsappUrl({ title: "", text: "ਸੰਤਹੁ", url })).toBe(
    `https://wa.me/?text=${encodeURIComponent(`ਸੰਤਹੁ\n\n${url}`)}`,
  );
});
