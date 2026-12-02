/**
 * One layout for every share image: a self-contained HTML page the size of
 * the image, which a browser screenshots (tools/share-render). HTML because
 * the browser is the renderer that shapes Gurmukhi right everywhere it has to
 * run; see README.md for the test that decided it.
 *
 * The page sizes its own text: a script steps through `fitSteps` with the
 * shared `chooseFit` and marks `<html data-fit>` with the step it chose, or
 * "overflow" if none fits (the renderer refuses to save that).
 */
import { type Day, toGurmukhiDigits } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { chooseFit, type FitRange, type FitStep, fitSteps } from "./fit.ts";
import { DARBAR, darbarFrame, lotusDivider, toSvg } from "./frame.ts";
import {
  english,
  normalizeText,
  punjabiDate,
  shabadText,
  sourceName,
  timestamp,
  viakhya,
} from "./text.ts";

export type Format = "status" | "post" | "line";

export const SIZES: Record<Format, { width: number; height: number }> = {
  status: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
  line: { width: 1080, height: 1080 },
};

/**
 * The handle printed at the foot of every share image, where people can find us.
 * A social handle rather than the website: the app may launch before the site.
 * Change it here when the accounts are set up.
 */
export const HANDLE = "@dailyhukamnama";

/** Font files for Mukta Mahee, by weight, as URLs the page can load (data: URLs work). */
export type FontUrls = Record<500 | 600 | 700 | 800, string>;

export interface CardOptions {
  fonts: FontUrls;
  /** Post: add the English translation under the shabad. */
  english?: boolean;
  /** Line: which verse (index into `day.verses`). Defaults to the first Rahao line. */
  verse?: number;
  /** Line: the translation shown under the verse. */
  translation?: "en" | "pa";
  /** Line: where the verse starts in the recitation, shown as "▶ m:ss". */
  at?: number;
}

/** The kit is drawn for a 270-wide card; a 1080 image shows it at 4×. */
const SCALE = 4;
/** Content starts clear of the corner rosettes, with air. */
const INSET = (DARBAR.outer + DARBAR.corner + 8) * SCALE;

const RANGES: Record<Format, FitRange> = {
  status: { max: 56, min: 30, step: 2, ratio: 0.6, minT: 22 },
  // The longest days (2,120 characters of Gurbani on 26 Apr 2026) only fit a
  // 4:5 card near 20px: small, but Gurbani is never cut short.
  post: { max: 76, min: 18, step: 2, ratio: 0.5, minT: 22 },
  line: { max: 84, min: 34, step: 2, ratio: 0.5, minT: 26 },
};

const c = palettes.light;

/** Drawn, not typed: Mukta Mahee has no ▶, and the morning run's Ubuntu would substitute another font's. */
const PLAY = `<svg class="tri" viewBox="0 0 10 12" aria-label="▶"><path d="M0 0L10 6L0 12Z" fill="${c.verse}"/></svg>`;

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);

/**
 * Gurbani as HTML that never wraps a danda away from its word. A line may
 * break after ॥ but also at the space before it, so without this a line could
 * open with "॥" or leave "੧੧॥" alone on the last line.
 */
export function gurbaniHtml(text: string): string {
  return esc(text).replace(/(\S+) (॥[॥੦-੯]*)/g, '<span class="nb">$1 $2</span>');
}

/** The verse a Line card shows by default: the first that ends in ਰਹਾਉ, else the second line. */
export function defaultVerse(day: Day): number {
  const rahao = day.verses.findIndex((v) => v.gurmukhi.includes("ਰਹਾਉ"));
  return rahao >= 0 ? rahao : Math.min(1, day.verses.length - 1);
}

interface Parts {
  header: string;
  body: string;
  footer: string;
  steps: FitStep[];
}

function statusParts(day: Day): Parts {
  const v = viakhya(day.verses);
  return {
    header: `<div class="title">ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ</div>
      <div class="place">ਸ੍ਰੀ ਦਰਬਾਰ ਸਾਹਿਬ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ</div>
      <div class="divider">${toSvg(lotusDivider())}</div>`,
    body: `<p class="gurbani">${gurbaniHtml(shabadText(day.verses))}</p>${
      v
        ? `<div class="tr"><div class="divider small">${toSvg(lotusDivider())}</div>
      <p class="label">ਵਿਆਖਿਆ · ${esc(sourceName(v.source, "pa"))}</p>
      <p class="translation pa">${esc(v.text)}</p></div>`
        : ""
    }`,
    footer: footer(day),
    // The viakhya gives way before the Gurbani gets small: on the longest
    // days the card carries the shabad alone, still at a readable size.
    steps: fitSteps(RANGES.status, { translation: !!v, dropMin: 24 }),
  };
}

function postParts(day: Day, opts: CardOptions): Parts {
  const en = opts.english ? english(day.verses) : null;
  return {
    header: `<div class="place">ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ · ਸ੍ਰੀ ਦਰਬਾਰ ਸਾਹਿਬ</div>
      <div class="divider">${toSvg(lotusDivider())}</div>`,
    body: `<p class="gurbani">${gurbaniHtml(shabadText(day.verses))}</p>${
      en
        ? `<div class="tr"><div class="divider small">${toSvg(lotusDivider())}</div>
      <p class="translation en">${esc(en.text)}</p>
      <p class="label en">Translation · ${esc(sourceName(en.source, "en"))}</p></div>`
        : ""
    }`,
    footer: footer(day),
    steps: fitSteps(RANGES.post, { translation: !!en, dropMin: 18 }),
  };
}

function lineParts(day: Day, opts: CardOptions): Parts {
  const index = opts.verse ?? defaultVerse(day);
  const verse = day.verses[index];
  if (!verse) throw new Error(`verse ${index} out of range (${day.verses.length} verses)`);
  const lang = opts.translation ?? "en";
  const tr = verse.translations[lang];
  return {
    header: `<div class="place">ਸ੍ਰੀ ਦਰਬਾਰ ਸਾਹਿਬ · ${esc(punjabiDate(day.date))}</div>
      <div class="divider">${toSvg(lotusDivider())}</div>`,
    body: `<p class="gurbani line">${gurbaniHtml(normalizeText(verse.gurmukhi))}</p>${
      tr
        ? `<div class="tr"><p class="translation ${lang} line">${esc(normalizeText(tr.text))}</p>
      <p class="label ${lang}">${esc(sourceName(tr.source, lang))}</p></div>`
        : ""
    }`,
    footer: `<div class="divider">${toSvg(lotusDivider())}</div>
      <div class="foot three">${
        opts.at !== undefined
          ? `<span class="play">${PLAY}${timestamp(opts.at)}</span>`
          : "<span></span>"
      }<span>ਅੰਗ ${toGurmukhiDigits(day.shabad.ang)}</span><span class="site">${HANDLE}</span></div>`,
    // A single verse never needs to drop its translation at these sizes.
    steps: fitSteps(RANGES.line, { translation: !!tr }),
  };
}

function footer(day: Day): string {
  return `<div class="divider">${toSvg(lotusDivider())}</div>
    <div class="foot"><span>${esc(punjabiDate(day.date))}</span><span>ਅੰਗ ${toGurmukhiDigits(day.shabad.ang)}</span></div>
    <div class="site">${HANDLE}</div>`;
}

/** The card for one Day in one format, as a standalone HTML page. */
export function cardHtml(day: Day, format: Format, opts: CardOptions): string {
  const { width, height } = SIZES[format];
  const parts =
    format === "status"
      ? statusParts(day)
      : format === "post"
        ? postParts(day, opts)
        : lineParts(day, opts);
  const faces = Object.entries(opts.fonts)
    .map(
      ([weight, url]) =>
        `@font-face{font-family:"Mukta Mahee";font-weight:${weight};src:url("${url}")}`,
    )
    .join("");
  const frame = toSvg(darbarFrame(width / SCALE, height / SCALE));

  return `<!doctype html>
<html lang="pa" data-format="${format}"><head><meta charset="utf-8">
<style>
${faces}
*{box-sizing:border-box;margin:0}
html,body{width:${width}px;height:${height}px;background:${c.background};overflow:hidden}
body{font-family:"Mukta Mahee",sans-serif;color:${c.foreground};-webkit-font-smoothing:antialiased}
.card{position:relative;width:${width}px;height:${height}px;--g:48px;--t:28px}
.frame{position:absolute;inset:0;width:100%;height:100%}
.frame svg{display:block;width:100%;height:100%}
.content{position:absolute;inset:${INSET}px;display:flex;flex-direction:column;align-items:stretch;text-align:center}
header,footer{flex:none}
.title{font-size:58px;font-weight:700;line-height:1.25;color:${c.foreground}}
.place{font-size:32px;font-weight:600;line-height:1.4;color:${c.mutedForeground}}
.divider{display:flex;justify-content:center;margin:18px 0 10px}
.divider svg{width:60%;height:auto}
.divider.small{margin:calc(var(--g) * .45) 0 calc(var(--g) * .2)}
.divider.small svg{width:60%}
.body{flex:1;min-height:0;display:flex;flex-direction:column;padding:12px 0}
.fit{margin:auto 0;width:100%}
.gurbani{font-size:var(--g);font-weight:700;line-height:1.55;color:${c.verse};text-align:justify;text-align-last:center;overflow-wrap:anywhere}
.gurbani.line{text-align:center;font-weight:800;line-height:1.45}
.label{font-size:max(20px,calc(var(--t) * .8));font-weight:600;color:${c.highlight};line-height:1.4;margin-bottom:6px}
.label.en{margin:10px 0 0}
.translation{font-size:var(--t);font-weight:500;line-height:1.6;color:${c.foreground};text-align:justify;text-align-last:center;overflow-wrap:anywhere}
.translation.en{color:${c.mutedForeground}}
.translation.line{text-align:center;margin-top:calc(var(--g) * .35)}
.card[data-drop="1"] .tr{display:none}
.foot{display:flex;justify-content:space-between;align-items:baseline;font-size:28px;font-weight:600;color:${c.mutedForeground};line-height:1.4}
footer .site{font-size:24px;font-weight:600;color:${c.mutedForeground};letter-spacing:.02em;margin-top:2px}
.foot .site{font-size:24px}
.foot.three{display:grid;grid-template-columns:1fr auto 1fr}
.foot.three>:first-child{text-align:left}.foot.three>:last-child{text-align:right}
.nb{white-space:nowrap}
.play{color:${c.verse};font-weight:700}
.tri{width:.62em;height:.74em;margin-right:.35em;vertical-align:-.02em}
</style></head>
<body><div class="card">
<div class="frame">${frame}</div>
<div class="content">
<header>${parts.header}</header>
<div class="body"><div class="fit">${parts.body}</div></div>
<footer>${parts.footer}</footer>
</div></div>
<script>
const steps = ${JSON.stringify(parts.steps)};
const chooseFit = ${chooseFit.toString()};
const card = document.querySelector(".card");
const box = document.querySelector(".body");
const fit = document.querySelector(".fit");
const apply = (s) => {
  card.style.setProperty("--g", s.g + "px");
  card.style.setProperty("--t", s.t + "px");
  card.dataset.drop = s.drop ? "1" : "";
};
document.fonts.ready.then(() => {
  const room = () => box.clientHeight - parseFloat(getComputedStyle(box).paddingTop) - parseFloat(getComputedStyle(box).paddingBottom);
  const i = chooseFit(steps, (s) => {
    apply(s);
    return fit.offsetHeight <= room() + 0.5 && fit.scrollWidth <= fit.clientWidth + 0.5;
  });
  if (i === null) apply(steps[steps.length - 1]);
  document.documentElement.dataset.fit = i === null ? "overflow" : String(i);
});
</script>
</body></html>`;
}
