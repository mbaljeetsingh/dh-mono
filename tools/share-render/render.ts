/**
 * A Day's share images, rendered by Chromium from @dh/share-card's layout.
 *
 *   vpx render.ts --day day.json --out share/2026-12-01 [--verse N] [--at SEC] [--translation en|pa]
 *
 * Writes status.png (1080×1920), post.png (1080×1350) and line.png (1080×1080), which
 * align.yml uploads to the site's /api/share/<date>/<format>, and the shabad explained in
 * Punjabi, Hindi and English (pa-1.png, hi-1.png, en-1.png; -2 and -3 on long days), which
 * post-social.ts posts after post.png.
 *
 * Chromium, not Satori in the Worker: Satori's Worker-capable build mis-shapes
 * Gurmukhi (see packages/share-card/README.md).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { firstStartOf, parseDay, type Day } from "@dh/core";
import {
  cardHtml,
  type CardOptions,
  defaultVerse,
  explanation,
  type FontUrls,
  type Format,
  MAX_PAGES,
  SIZES,
} from "@dh/share-card";

const { values } = parseArgs({
  options: {
    day: { type: "string" },
    out: { type: "string" },
    verse: { type: "string" },
    at: { type: "string" },
    translation: { type: "string", default: "en" },
  },
});
if (!values.day || !values.out) {
  console.error("usage: vpx render.ts --day day.json --out DIR [--verse N] [--at SEC]");
  process.exit(2);
}
const out = values.out;

const day: Day = parseDay(JSON.parse(await readFile(values.day, "utf8")));
const verse = values.verse === undefined ? defaultVerse(day) : Number(values.verse);
// The Day file only carries recitation timings once the aligner has checked
// them against today's audio, so they can stand in for --at.
const recited = day.audio.recitation?.lines;
const at = values.at !== undefined ? Number(values.at) : recited && firstStartOf(recited, verse);

const require = createRequire(import.meta.url);
const font = async (name: string) =>
  `data:font/ttf;base64,${(await readFile(require.resolve(`@dh/share-card/fonts/${name}.ttf`))).toString("base64")}`;
const fonts: FontUrls = {
  500: await font("MuktaMahee-Medium"),
  600: await font("MuktaMahee-SemiBold"),
  700: await font("MuktaMahee-Bold"),
  800: await font("MuktaMahee-ExtraBold"),
  hindi: { 500: await font("Mukta-Medium"), 700: await font("Mukta-Bold") },
};

const options: CardOptions = {
  fonts,
  verse,
  translation: values.translation === "pa" ? "pa" : "en",
  ...(at != null ? { at } : {}),
};

await mkdir(out, { recursive: true });
const browser = await chromium.launch();

/** The card as a PNG, or null when its text doesn't fit at any size. */
async function draw(format: Format, page?: CardOptions["page"]): Promise<Buffer | null> {
  const tab = await browser.newPage({ viewport: SIZES[format], deviceScaleFactor: 1 });
  try {
    await tab.setContent(cardHtml(day, format, { ...options, ...(page ? { page } : {}) }));
    await tab.waitForSelector("html[data-fit]", { state: "attached" });
    const fit = await tab.evaluate(() => document.documentElement.dataset.fit);
    return fit === "overflow" ? null : await tab.screenshot();
  } finally {
    await tab.close();
  }
}

async function save(name: string, png: Buffer) {
  const file = join(out, `${name}.png`);
  await writeFile(file, png);
  console.error(file);
}

try {
  for (const format of ["status", "post", "line"] as const) {
    const png = await draw(format);
    // Never ship a card with Gurbani cut off by the frame.
    if (!png) throw new Error(`${day.date} ${format}: text doesn't fit at any size`);
    await save(format, png);
  }
  for (const lang of ["pa", "hi", "en"] as const) {
    if (!explanation(day.verses, lang)) continue;
    let pages: (Buffer | null)[] = [null];
    for (let count = 1; count <= MAX_PAGES && pages.includes(null); count++) {
      pages = [];
      for (let index = 0; index < count; index++) pages.push(await draw(lang, { index, count }));
    }
    // The site and the app don't use these, so a day too long for them still gets its images.
    if (pages.includes(null)) console.error(`::warning::${day.date} ${lang}: explanation left out`);
    else for (const [i, png] of pages.entries()) await save(`${lang}-${i + 1}`, png!);
  }
} finally {
  await browser.close();
}
