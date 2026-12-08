/**
 * The images of Share (`post`) and link previews, for every day in a range: days from before align.yml drew
 * them, or all of them again after the card's design changes.
 *
 *   TOKEN=... ORIGIN=https://hukamnama.app vpx backfill.ts --from 2002-01-01 --to 2026-12-04
 *   vpx backfill.ts --from 2026-12-01 --to 2026-12-04 --out DIR    (writes files, uploads nothing)
 *
 * Newest first. Run by backfill-images.yml; running it again only draws the same images again.
 * With ORIGIN, each day is the site's (its text may be SGPC's choice of shabads, not BaniDB's
 * for that date); with only --out, BaniDB's.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { banidbUrlFor, type Day, dayFromBaniDb, hukamnamaFrom, parseDay } from "@dh/core";
import { openCards } from "./draw.ts";

const { values } = parseArgs({
  options: { from: { type: "string" }, to: { type: "string" }, out: { type: "string" } },
});
const { from, to, out } = values;
const { TOKEN, ORIGIN } = process.env;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
if (!from || !to || !DATE.test(from) || !DATE.test(to) || !(out || (TOKEN && ORIGIN))) {
  console.error(
    "usage: backfill.ts --from YYYY-MM-DD --to YYYY-MM-DD (--out DIR, or TOKEN, ORIGIN)",
  );
  process.exit(2);
}

/** Enough to finish in an hour or two without leaning on BaniDB. */
const AT_ONCE = 4;
const TRIES = 5;

const dates: string[] = [];
for (let t = Date.parse(to); t >= Date.parse(from); t -= 86_400_000)
  dates.push(new Date(t).toISOString().slice(0, 10));

async function request(url: string, init?: RequestInit): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) }).catch(
      (error: unknown) => {
        if (attempt === TRIES) throw error;
      },
    );
    const again = !res || res.status === 429 || res.status >= 500;
    if (res && (!again || attempt === TRIES)) return res;
    const wait = Number(res?.headers.get("retry-after")) || attempt * 5;
    await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 120) * 1000));
  }
}

if (out) await mkdir(out, { recursive: true });
const cards = await openCards();
const count = { drawn: 0, none: 0, failed: 0 };

/** The day, or null for a date with no Hukamnama. */
async function dayOf(date: string): Promise<Day | null> {
  if (ORIGIN) {
    const res = await request(`${ORIGIN}/api/days/${date}`);
    if (res.ok) return parseDay(await res.json());
    // The site answers 404 both for a date with no Hukamnama and when BaniDB failed while it
    // built the day: ask BaniDB, which tells the two apart (and is retried).
    if (res.status !== 404) throw new Error(`the site answered ${res.status}`);
  }
  const res = await request(banidbUrlFor(date));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`BaniDB ${res.status}`);
  const body = hukamnamaFrom(date, await res.json());
  return body.shabads?.length ? dayFromBaniDb(body) : null;
}

async function one(date: string): Promise<keyof typeof count> {
  const day = await dayOf(date);
  if (!day || day.date !== date) return "none";
  for (const format of ["post", "preview"] as const) {
    const png = await cards.draw(day, format);
    if (!png) throw new Error(`${format}: text doesn't fit at any size`);
    if (out) await writeFile(join(out, `${date}-${format}.png`), png);
    else await upload(`/api/share/${date}/${format}`, png);
  }
  return "drawn";
}

async function upload(path: string, png: Buffer) {
  const put = await request(ORIGIN + path, {
    method: "PUT",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "image/png" },
    body: new Uint8Array(png),
  });
  // A refused token would be refused for every day.
  if (put.status === 401 || put.status === 503) {
    console.error(`::error::upload refused: ${put.status}`);
    process.exit(1);
  }
  if (!put.ok) throw new Error(`upload ${put.status}`);
}

const queue = dates.values();
async function worker() {
  for (const date of queue) {
    try {
      count[await one(date)]++;
    } catch (error) {
      count.failed++;
      console.log(`::warning::${date}: ${error instanceof Error ? error.message : String(error)}`);
    }
    const done = count.drawn + count.none + count.failed;
    if (done % 100 === 0) console.log(`${done} of ${dates.length}, at ${date}`);
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, worker));
await cards.close();
console.log(`${count.drawn} drawn, ${count.none} with no Hukamnama, ${count.failed} failed`);
if (count.failed) process.exitCode = 1;
