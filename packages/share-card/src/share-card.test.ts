import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { parseDay } from "@dh/core";
import { DARBAR, darbarFrame, lotusDivider, type SvgNode, toSvg } from "./frame.ts";
import { cardHtml, defaultVerse, gurbaniHtml } from "./layout.ts";
import { normalizeText, punjabiDate, shabadText, timestamp, viakhya } from "./text.ts";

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
  it("draws corners at a fixed size whatever the card's size", () => {
    const corners = (w: number, h: number) =>
      find(darbarFrame(w, h), (n) => n.tag === "rect" && n.attrs.fill === "#ffffff").map((n) => [
        n.attrs.width,
        n.attrs.height,
      ]);
    expect(corners(270, 480)).toEqual(corners(270, 270));
    expect(corners(270, 480)).toHaveLength(4);
    expect(corners(270, 480)[0]).toEqual([DARBAR.corner + 2, DARBAR.corner + 2]);
  });

  it("fills each side with whole vine tiles that end exactly at the corners", () => {
    for (const [w, h] of [
      [270, 480],
      [270, 337.5],
      [270, 270],
    ] as const) {
      const svg = darbarFrame(w, h, "t");
      expect(find(svg, (n) => n.tag === "pattern")).toHaveLength(0);
      const band = (name: string) => find(svg, (n) => n.attrs["data-band"] === `t-${name}`)[0]!;
      const tiles = (name: string) => band(name).children;
      // Bottom and right are mirrors of top and left, so all four sides match.
      expect(tiles("bottom")).toBe(tiles("top"));
      expect(tiles("right")).toBe(tiles("left"));
      // Whole tiles, each within 10% of the drawn 22 units.
      for (const side of ["top", "left"]) {
        const scales = tiles(side).map((g) =>
          Number(/scale\(([\d.]+) 1\)/.exec(String(g.attrs.transform))![1]),
        );
        expect(scales.every((s) => s > 0.9 && s < 1.1)).toBe(true);
      }
      // The last top tile ends where the right corner begins.
      const top = tiles("top");
      const last = /translate\(([\d.]+) /.exec(String(top.at(-1)!.attrs.transform))![1];
      const scale = Number(/scale\(([\d.]+) 1\)/.exec(String(top.at(-1)!.attrs.transform))![1]);
      const from = DARBAR.outer + DARBAR.corner + 1;
      expect(Number(last) + 22 * scale).toBeCloseTo(w - from, 0);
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
    expect(html).toContain("dailyhukamnama.beejaysoft.com");
    expect(html).toContain("width:1080px;height:1920px");
  });

  it("adds English to a Post only when asked", () => {
    expect(cardHtml(day, "post", { fonts })).not.toContain("Translation ·");
    expect(cardHtml(day, "post", { fonts, english: true })).toContain("Translation · BaniDB");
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
