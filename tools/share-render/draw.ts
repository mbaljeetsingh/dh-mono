/** Draws a Day's cards in Chromium, for render.ts and backfill.ts. */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { Day } from "@dh/core";
import { cardHtml, type CardOptions, type FontUrls, type Format, SIZES } from "@dh/share-card";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const font = async (name: string) =>
  `data:font/ttf;base64,${(await readFile(require.resolve(`@dh/share-card/fonts/${name}.ttf`))).toString("base64")}`;

/** The date in Amritsar, which the Hukamnama's day follows. */
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export async function openCards() {
  const fonts: FontUrls = {
    500: await font("MuktaMahee-Medium"),
    600: await font("MuktaMahee-SemiBold"),
    700: await font("MuktaMahee-Bold"),
    800: await font("MuktaMahee-ExtraBold"),
  };
  const browser = await chromium.launch();
  return {
    /** The card as a PNG, or null when its text doesn't fit at any size. */
    async draw(
      day: Day,
      format: Format,
      options: Omit<CardOptions, "fonts"> = {},
    ): Promise<Buffer | null> {
      const tab = await browser.newPage({ viewport: SIZES[format], deviceScaleFactor: 1 });
      try {
        await tab.setContent(
          cardHtml(day, format, { past: day.date < today(), ...options, fonts }),
        );
        await tab.waitForSelector("html[data-fit]", { state: "attached" });
        const fit = await tab.evaluate(() => document.documentElement.dataset.fit);
        return fit === "overflow" ? null : await tab.screenshot();
      } finally {
        await tab.close();
      }
    },
    close: () => browser.close(),
  };
}
