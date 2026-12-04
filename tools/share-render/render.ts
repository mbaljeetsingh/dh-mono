/**
 * A Day's share images, rendered by Chromium from @dh/share-card's layout.
 *
 *   vpx render.ts --day day.json --out share/2026-12-01 [--verse N] [--at SEC] [--translation en|pa]
 *
 * Writes status.png (1080×1920), post.png (1080×1350), line.png (1080×1080) and preview.png (1200×630), which
 * align.yml uploads to the site's /api/share/<date>/<format>, and the shabad explained in
 * Punjabi and English (pa.png, en.png), which post-social.ts posts after post.png.
 *
 * Chromium, not Satori in the Worker: Satori's Worker-capable build mis-shapes
 * Gurmukhi (see packages/share-card/README.md).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { firstStartOf, parseDay, type Day } from "@dh/core";
import { type CardOptions, defaultVerse, explanation } from "@dh/share-card";
import { openCards } from "./draw.ts";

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

const options: Omit<CardOptions, "fonts"> = {
  verse,
  translation: values.translation === "pa" ? "pa" : "en",
  ...(at != null ? { at } : {}),
};

await mkdir(out, { recursive: true });
const cards = await openCards();

async function save(name: string, png: Buffer) {
  const file = join(out, `${name}.png`);
  await writeFile(file, png);
  console.error(file);
}

try {
  for (const format of ["status", "post", "line", "preview"] as const) {
    const png = await cards.draw(day, format, options);
    // Never ship a card with Gurbani cut off by the frame.
    if (!png) throw new Error(`${day.date} ${format}: text doesn't fit at any size`);
    await save(format, png);
  }
  for (const lang of ["pa", "en"] as const) {
    if (!explanation(day.verses, lang)) continue;
    const png =
      (await cards.draw(day, lang, options)) ??
      (await cards.draw(day, lang, { ...options, short: true }));
    // The site and the app don't use these, so a day too long for them still gets its images.
    if (png) await save(lang, png);
    else console.error(`::warning::${day.date} ${lang}: explanation left out`);
  }
} finally {
  await cards.close();
}
