/**
 * A Day's share images, rendered by Chromium from @dh/share-card's layout.
 *
 *   vpx render.ts --day day.json --out share/2026-12-01 [--verse N] [--at SEC] [--english] [--translation en|pa]
 *
 * Writes status.png (1080×1920), post.png (1080×1350) and line.png
 * (1080×1080). In production they belong in R2 at share/YYYY-MM-DD/<format>.png
 * next to days/YYYY-MM-DD.json; until something uploads them (#26) the align
 * workflow keeps them as a run artifact.
 *
 * Chromium, not Satori in the Worker: Satori's Worker-capable build mis-shapes
 * Gurmukhi (see packages/share-card/README.md).
 */
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { firstStartOf, parseDay, type Day } from "@dh/core";
import {
  cardHtml,
  type CardOptions,
  defaultVerse,
  type FontUrls,
  type Format,
  SIZES,
} from "@dh/share-card";

const { values } = parseArgs({
  options: {
    day: { type: "string" },
    out: { type: "string" },
    verse: { type: "string" },
    at: { type: "string" },
    english: { type: "boolean", default: false },
    translation: { type: "string", default: "en" },
  },
});
if (!values.day || !values.out) {
  console.error("usage: vpx render.ts --day day.json --out DIR [--verse N] [--at SEC] [--english]");
  process.exit(2);
}

const day: Day = parseDay(JSON.parse(await readFile(values.day, "utf8")));
const verse = values.verse === undefined ? defaultVerse(day) : Number(values.verse);
// The Day file only carries recitation timings once the aligner has checked
// them against today's audio, so they can stand in for --at.
const recited = day.audio.recitation?.lines;
const at = values.at !== undefined ? Number(values.at) : recited && firstStartOf(recited, verse);

const require = createRequire(import.meta.url);
const font = async (name: string) =>
  `data:font/ttf;base64,${(await readFile(require.resolve(`@dh/share-card/fonts/MuktaMahee-${name}.ttf`))).toString("base64")}`;
const fonts: FontUrls = {
  500: await font("Medium"),
  600: await font("SemiBold"),
  700: await font("Bold"),
  800: await font("ExtraBold"),
};

const options: CardOptions = {
  fonts,
  english: values.english,
  verse,
  translation: values.translation === "pa" ? "pa" : "en",
  ...(at != null ? { at } : {}),
};

await mkdir(values.out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const format of ["status", "post", "line"] as const satisfies Format[]) {
    const page = await browser.newPage({ viewport: SIZES[format], deviceScaleFactor: 1 });
    await page.setContent(cardHtml(day, format, options));
    await page.waitForSelector("html[data-fit]", { state: "attached" });
    const fit = await page.evaluate(() => document.documentElement.dataset.fit);
    // Never ship a card with Gurbani cut off by the frame.
    if (fit === "overflow") throw new Error(`${day.date} ${format}: text doesn't fit at any size`);
    const file = join(values.out, `${format}.png`);
    await page.screenshot({ path: file });
    await page.close();
    console.error(`${file} (fit step ${fit})`);
  }
} finally {
  await browser.close();
}
