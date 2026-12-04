import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { parseDay } from "@dh/core";
import { DARBAR, darbarFrame, lotusDivider, type SvgNode, toSvg } from "./frame.ts";
import { cardHtml, defaultVerse, gurbaniHtml } from "./layout.ts";
import {
  english,
  explanation,
  normalizeText,
  paginate,
  punjabiDate,
  shabadText,
  timestamp,
  viakhya,
} from "./text.ts";

const day = parseDay(
  JSON.parse(
    readFileSync(new URL("../../core/fixtures/day-2026-12-01.json", import.meta.url), "utf8"),
  ),
);
const fonts = { 500: "m.ttf", 600: "s.ttf", 700: "b.ttf", 800: "x.ttf" };

const find = (n: SvgNode, pred: (n: SvgNode) => boolean): SvgNode[] => [
  ...(pred(n) ? [n] : []),
  ...n.children.flatMap((c) => find(c, pred)),
];

describe("text", () => {
  it("moves tippi after the vowel sign it was typed before (BaniDB's ਸਮੰੁਦਰ)", () => {
    expect(normalizeText("ਸੰਸਾਰ-ਸਮੰੁਦਰ")).toBe("ਸੰਸਾਰ-ਸਮੁੰਦਰ");
    expect(normalizeText("ਨਹੀਂ ਹੁੰਦਾ")).toBe("ਨਹੀਂ ਹੁੰਦਾ"); // already right: untouched
  });

  it("leaves BaniDB's Gurbani exactly as it is, on every sample day", () => {
    for (const path of [
      "../../core/fixtures/day-2026-12-01.json",
      "../days/day-2025-12-18.json",
      "../days/day-2025-12-26.json",
      "../days/day-2026-04-26.json",
    ]) {
      const { verses } = parseDay(JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")));
      expect(shabadText(verses)).toBe(verses.map((v) => v.gurmukhi).join(" "));
    }
  });

  it("joins the doubled danda left where verses' teeka run together", () => {
    expect(normalizeText("ਲੈਂਦਾ ਹੈ । ।  ਸਾਰਾ")).toBe("ਲੈਂਦਾ ਹੈ । ਸਾਰਾ");
  });

  it("takes Prof. Sahib Singh's viakhya, leaving out the heading's other teeka", () => {
    const v = viakhya(day.verses)!;
    expect(v.source).toBe("ss");
    expect(v.text.startsWith("ਸਰਬ-ਵਿਆਪਕ")).toBe(true);
    expect(v.text).not.toContain("ਸਮੰੁਦਰ");
  });

  it("drops BaniDB's pada marks from the English and spaces out its Hindi sentences", () => {
    expect(english(day.verses)!.text).not.toContain("||");
    expect(explanation(day.verses, "hi")!.parts.join(" ")).not.toMatch(/।[\u0905-\u0939]/);
  });

  it("spreads an explanation over pages without losing or splitting a verse", () => {
    const parts = explanation(day.verses, "pa")!.parts;
    const pages = paginate(parts, 3);
    expect(pages.join(" ")).toBe(parts.join(" "));
    expect(pages.every((p) => p.length > 0)).toBe(true);
  });

  it("writes the date in Punjabi with Gurmukhi digits", () => {
    expect(punjabiDate("2026-12-01")).toBe("ਮੰਗਲਵਾਰ, ੧ ਦਸੰਬਰ ੨੦੨੬");
    expect(punjabiDate("2026-04-26")).toBe("ਐਤਵਾਰ, ੨੬ ਅਪ੍ਰੈਲ ੨੦੨੬");
  });

  it("formats a timestamp", () => {
    expect(timestamp(140.6)).toBe("2:20");
    expect(timestamp(5)).toBe("0:05");
  });
});

describe("frame", () => {
  it("puts a rosette of one size on each corner of the rule, whatever the card's size", () => {
    for (const [w, h] of [
      [270, 480],
      [270, 270],
    ] as const) {
      const corners = find(darbarFrame(w, h), (n) => n.attrs.fill === "#ffffff");
      expect(corners.map((n) => [n.attrs.cx, n.attrs.cy])).toEqual([
        [DARBAR.outer, DARBAR.outer],
        [DARBAR.outer, h - DARBAR.outer],
        [w - DARBAR.outer, DARBAR.outer],
        [w - DARBAR.outer, h - DARBAR.outer],
      ]);
      expect(new Set(corners.map((n) => n.attrs.r)).size).toBe(1);
    }
  });

  it("serialises to SVG markup", () => {
    const markup = toSvg(lotusDivider());
    expect(markup.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 18"')).toBe(
      true,
    );
    expect(markup).toContain("<path");
  });
});

describe("layout", () => {
  it("keeps every danda with the word before it", () => {
    expect(gurbaniHtml("ਧਿਆਵਹਿ ॥੧੧॥")).toBe('<span class="nb">ਧਿਆਵਹਿ ॥੧੧॥</span>');
    expect(gurbaniHtml("ਮਹਲਾ ੫ ॥ ਵਿਚਿ")).toBe('ਮਹਲਾ <span class="nb">੫ ॥</span> ਵਿਚਿ');
  });

  it("builds a Status page with header, shabad, viakhya, date, Ang and site", () => {
    const html = cardHtml(day, "status", { fonts });
    expect(html).toContain('data-format="status"');
    expect(html).toContain("ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ");
    expect(html).toContain("ਸਭ ਚਿੰਤਾ ਗਣਤ");
    expect(html).toContain("ਵਿਆਖਿਆ · ਪ੍ਰੋ. ਸਾਹਿਬ ਸਿੰਘ");
    expect(html).toContain("ਅੰਗ ੬੨੩");
    expect(html).toContain("hukamnama.app");
    expect(html).toContain("width:1080px;height:1920px");
  });

  it("explains the shabad in each language, naming whose words they are", () => {
    expect(cardHtml(day, "pa", { fonts })).toContain("ਪ੍ਰੋ. ਸਾਹਿਬ ਸਿੰਘ");
    expect(cardHtml(day, "hi", { fonts })).toContain("प्रो. साहिब सिंह");
    const en = cardHtml(day, "en", { fonts, page: { index: 1, count: 2 } });
    expect(en).toContain("BaniDB · 2/2");
  });

  it("shows the Rahao line by default on a Line card, with its timestamp", () => {
    expect(defaultVerse(day)).toBe(6);
    const html = cardHtml(day, "line", { fonts, at: 140 });
    expect(html).toContain("ਰਹਾਉ");
    expect(html).toContain('aria-label="▶"');
    expect(html).toContain("2:20</span>");
    expect(() => cardHtml(day, "line", { fonts, verse: 99 })).toThrow(/out of range/);
  });
});
