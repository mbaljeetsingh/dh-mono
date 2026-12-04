/**
 * Today's Day from BaniDB, with no audio yet: what the aligner aligns against
 * until the poll cron writes real days to R2. Mapped by @dh/core's
 * dayFromBaniDb, the same mapping the cron uses.
 *
 *   vpx scripts/day.ts [--out day.json] [--date YYYY-MM-DD]
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { banidbUrlFor, dayFromBaniDb, hukamnamaFrom, type BaniDbHukamnama } from "@dh/core";

const { values } = parseArgs({
  options: { out: { type: "string" }, date: { type: "string" } },
});
const url = values.date ? banidbUrlFor(values.date) : "https://api.banidb.com/v2/hukamnamas/today";
const res = await fetch(url);
if (!res.ok) throw new Error(`${url}: ${res.status}`);
const body: unknown = await res.json();
const day = dayFromBaniDb(
  values.date ? hukamnamaFrom(values.date, body) : (body as BaniDbHukamnama),
);
const json = JSON.stringify(day, null, 2) + "\n";
if (values.out) writeFileSync(values.out, json);
else process.stdout.write(json);
console.error(`${day.date}: shabad ${day.shabad.id}, ${day.verses.length} verses`);
