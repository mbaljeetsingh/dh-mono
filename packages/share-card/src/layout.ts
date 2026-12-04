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
import { type Day, featuredVerses, isHeading, toGurmukhiDigits } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { chooseFit, type FitRange, type FitStep, fitSteps } from "./fit.ts";
import { darbarFrame, lotusDivider, toSvg } from "./frame.ts";
import {
  englishDate,
  explanation,
  type Meaning,
  normalizeText,
  punjabiDate,
  shabadText,
  sourceName,
  timestamp,
  viakhya,
} from "./text.ts";

/** `pa` and `en` explain the shabad in that language: the images after the post's first. */
export type Format = "status" | "post" | "line" | "preview" | Meaning;

export const SIZES: Record<Format, { width: number; height: number }> = {
  status: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
  line: { width: 1080, height: 1080 },
  // What WhatsApp, Facebook and others show above a shared link.
  preview: { width: 1200, height: 630 },
  pa: { width: 1080, height: 1350 },
  en: { width: 1080, height: 1350 },
};

/**
 * Printed at the foot of every share image, where people can find us: the website, which
 * has the recitation, the Katha and the full meaning.
 */
export const HANDLE = "hukamnama.app";

/** Font files for Mukta Mahee, by weight, as URLs the page can load (data: URLs work). */
export type FontUrls = Record<500 | 600 | 700 | 800, string>;

export interface CardOptions {
  fonts: FontUrls;
  /** Drawn after the day itself: the heading doesn't say "today's". */
  past?: boolean;
  /** Explanations: only the Rahao's, for days too long to explain on one image. */
  short?: boolean;
  /** Line: which verse (index into `day.verses`). Defaults to the first Rahao line. */
  verse?: number;
  /** Line: the translation shown under the verse. */
  translation?: "en" | "pa";
  /** Line: where the verse starts in the recitation, shown as "▶ m:ss". */
  at?: number;
}

/** The kit is drawn for a 270-wide card; a 1080 image shows it at 4×. */
const SCALE = 4;
/** An explanation that needs smaller text than this shows only the Rahao's instead. */
const EXPLANATION: FitRange = { max: 46, min: 28, step: 1, ratio: 1, minT: 28 };

const RANGES: Record<Exclude<Format, Meaning>, FitRange> = {
  status: { max: 64, min: 30, step: 1, ratio: 0.6, minT: 22 },
  // The longest days (2,120 characters of Gurbani on 26 Apr 2026) only fit a
  // 4:5 card near 26px: small, but Gurbani is never cut short.
  post: { max: 84, min: 18, step: 1, ratio: 0.5, minT: 22 },
  line: { max: 84, min: 34, step: 2, ratio: 0.5, minT: 26 },
  preview: { max: 84, min: 18, step: 2, ratio: 0.5, minT: 22 },
};

const c = palettes.light;
/** The amber of the ornament, darkened to read as text. */
const AMBER_TEXT = "#a85f0c";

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

const title = (past = false) => `<div class="title">${past ? "ਹੁਕਮਨਾਮਾ" : "ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ"}</div>
      <div class="place">ਸ੍ਰੀ ਦਰਬਾਰ ਸਾਹਿਬ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ</div>
      <div class="divider">${toSvg(lotusDivider())}</div>`;

/** The whole shabad, its Raag and Mahalla on a line of their own. */
function shabadHtml({ verses }: Day): string {
  const heading = isHeading(verses[0]!.gurmukhi) ? verses[0]! : null;
  return `${heading ? `<p class="raag">${gurbaniHtml(heading.gurmukhi)}</p>` : ""}
    <p class="gurbani">${gurbaniHtml(shabadText(heading ? verses.slice(1) : verses))}</p>`;
}

function statusParts(day: Day, past?: boolean): Parts {
  const v = viakhya(day.verses);
  return {
    header: title(past),
    body: `${shabadHtml(day)}${
      v
        ? `<div class="tr"><p class="label">ਵਿਆਖਿਆ · ${esc(sourceName(v.source, "pa"))}</p>
      <p class="translation">${esc(v.text)}</p></div>`
        : ""
    }`,
    footer: footer(day),
    // The viakhya gives way before the Gurbani gets small: on the longest
    // days the card carries the shabad alone, still at a readable size.
    steps: fitSteps(RANGES.status, { translation: !!v, dropMin: 24 }),
  };
}

function postParts(day: Day, past?: boolean): Parts {
  return {
    header: title(past),
    body: shabadHtml(day),
    footer: footer(day),
    steps: fitSteps(RANGES.post, { translation: false }),
  };
}

/** The Rahao alone: a link preview is a few centimetres wide, too small for the whole shabad. */
function previewParts(day: Day): Parts {
  return {
    // Never "today's": a link is opened on any day.
    header: `<div class="title">ਹੁਕਮਨਾਮਾ</div>
      <div class="place">ਸ੍ਰੀ ਦਰਬਾਰ ਸਾਹਿਬ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ</div>`,
    body: `<p class="gurbani line">${gurbaniHtml(shabadText(featuredVerses(day.verses)))}</p>`,
    footer: footer(day),
    steps: fitSteps(RANGES.preview, { translation: false }),
  };
}

const EXPLANATION_TEXT: Record<Meaning, { title: string; more: string }> = {
  pa: { title: "ਵਿਆਖਿਆ", more: "ਪੂਰੀ ਵਿਆਖਿਆ" },
  en: { title: "Meaning in English", more: "Full meaning" },
};

function explanationParts(day: Day, lang: Meaning, short: boolean): Parts {
  const verses = short ? featuredVerses(day.verses) : day.verses;
  const e = explanation(verses, lang);
  if (!e) throw new Error(`${day.date} has no ${lang} explanation`);
  const { title, more } = EXPLANATION_TEXT[lang];
  return {
    // The English isn't credited in posts (the owner's choice); the site they link to names it.
    header: `<div class="title">${title}</div>
      ${lang === "pa" ? `<div class="place">${esc(sourceName(e.source, lang))}</div>` : ""}
      <div class="divider">${toSvg(lotusDivider())}</div>`,
    // Alone, the Rahao's meaning needs the Rahao above it.
    body: `${short ? `<p class="gurbani line">${gurbaniHtml(shabadText(verses))}</p>` : ""}
      <p class="explanation${short ? " short" : ""}">${esc(e.text)}</p>
      ${short ? `<p class="label">${more}: ${HANDLE}</p>` : ""}`,
    footer: footer(day, lang),
    steps: fitSteps(short ? { ...EXPLANATION, max: 56, min: 18 } : EXPLANATION, {
      translation: false,
    }),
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
    footer: `<div class="foot">${
      opts.at !== undefined
        ? `<span class="play">${PLAY}${timestamp(opts.at)}</span>`
        : "<span></span>"
    }<span>ਅੰਗ ${toGurmukhiDigits(day.shabad.ang)}</span><span class="site">${HANDLE}</span></div>`,
    // A single verse never needs to drop its translation at these sizes.
    steps: fitSteps(RANGES.line, { translation: !!tr }),
  };
}

function footer(day: Day, lang: Meaning = "pa"): string {
  const [date, ang] =
    lang === "en"
      ? [englishDate(day.date, "short"), `Ang ${day.shabad.ang}`]
      : [punjabiDate(day.date), `ਅੰਗ ${toGurmukhiDigits(day.shabad.ang)}`];
  return `<div class="foot"><span>${esc(date)}</span><span class="site">${HANDLE}</span><span>${ang}</span></div>`;
}

/** The card for one Day in one format, as a standalone HTML page. */
export function cardHtml(day: Day, format: Format, opts: CardOptions): string {
  const { width, height } = SIZES[format];
  const parts =
    format === "status"
      ? statusParts(day, opts.past)
      : format === "post"
        ? postParts(day, opts.past)
        : format === "line"
          ? lineParts(day, opts)
          : format === "preview"
            ? previewParts(day)
            : explanationParts(day, format, opts.short ?? false);
  const faces = Object.entries(opts.fonts)
    .map(
      ([weight, url]) =>
        `@font-face{font-family:"Mukta Mahee";font-weight:${weight};src:url("${url}")}`,
    )
    .join("");
  const frame = toSvg(darbarFrame(width / SCALE, height / SCALE));

  return `<!doctype html>
<html lang="${format === "en" ? "en" : "pa"}" data-format="${format}"><head><meta charset="utf-8">
<style>
${faces}
*{box-sizing:border-box;margin:0}
html,body{width:${width}px;height:${height}px;background:${c.background};overflow:hidden}
body{font-family:"Mukta Mahee",sans-serif;color:${c.foreground};-webkit-font-smoothing:antialiased}
.card{position:relative;width:${width}px;height:${height}px;--g:48px;--t:28px;display:flex;flex-direction:column;text-align:center}
.frame{position:absolute;inset:0}
.frame svg{display:block;width:100%;height:100%}
header{flex:none;padding:48px 60px 0}
.title{font-size:62px;font-weight:700;line-height:1.2;color:${c.verse}}
.place{font-size:34px;font-weight:600;line-height:1.4;color:${c.mutedForeground}}
.divider{display:flex;justify-content:center;margin-top:8px}
.divider svg{width:46%;height:auto}
.body{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 48px}
.fit{margin:auto 0;width:100%}
.raag{font-size:calc(var(--g) * .8);font-weight:700;line-height:1.5;color:${AMBER_TEXT}}
.gurbani{font-size:var(--g);font-weight:700;line-height:1.5;color:${c.verse};text-align:justify;text-align-last:center;overflow-wrap:anywhere}
.gurbani.line{text-align:center;font-weight:800;line-height:1.45}
.label{font-size:26px;font-weight:700;line-height:1.4;color:${AMBER_TEXT};margin:calc(var(--g) * .4) 0 4px;padding-top:calc(var(--g) * .3);border-top:2px solid #e8c9a0}
.translation{font-size:var(--t);font-weight:500;line-height:1.5;text-align:justify;text-align-last:center;overflow-wrap:anywhere}
.translation.line{text-align:center;margin-top:calc(var(--g) * .35)}
.translation.line+.label{border:0;margin-top:0}
.explanation{font-size:var(--g);font-weight:500;line-height:1.5;text-align:justify;text-align-last:center}
.explanation.short{text-align:center;margin-top:calc(var(--g) * .5)}
.card[data-drop="1"] .tr{display:none}
footer{flex:none;padding:4px 52px 40px}
.foot{display:grid;grid-template-columns:1fr auto 1fr;align-items:baseline;font-size:30px;font-weight:700;line-height:1.4;color:${c.verse}}
.foot>:first-child{text-align:left}.foot>:last-child{text-align:right}
.site{color:${AMBER_TEXT}}
/* Clear of WhatsApp's and Instagram's own controls at the top and bottom of a Status. */
[data-format="status"] header{padding-top:100px}
[data-format="status"] .title{font-size:72px}
[data-format="status"] footer{padding-bottom:80px}
.nb{white-space:nowrap}
.play{color:${c.verse};font-weight:700}
.tri{width:.62em;height:.74em;margin-right:.35em;vertical-align:-.02em}
</style></head>
<body><div class="card">
<div class="frame">${frame}</div>
<header>${parts.header}</header>
<div class="body"><div class="fit">${parts.body}</div></div>
<footer>${parts.footer}</footer>
</div>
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
