/**
 * The Day to align against, with no audio yet (each run adds its own kind's).
 *
 * With ORIGIN (align.yml passes the site's), the day as the site holds it: the poll and the
 * archive write a day before they start this workflow, and its text may be SGPC's choice
 * of shabads rather than BaniDB's for that date (sgpc-hukamnama.ts in @dh/core). Timings
 * name verses by their place in the text, so they must be made from exactly that text.
 * Without ORIGIN (a run by hand), BaniDB's, mapped by @dh/core's dayFromBaniDb as the
 * site's is.
 *
 *   ORIGIN=https://hukamnama.app vpx scripts/day.ts --date YYYY-MM-DD [--out day.json]
 *   vpx scripts/day.ts [--out day.json] [--date YYYY-MM-DD]
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  banidbUrlFor,
  dayFromBaniDb,
  hukamnamaFrom,
  parseDay,
  type BaniDbHukamnama,
  type Day,
} from "@dh/core";

const { values } = parseArgs({
  options: { out: { type: "string" }, date: { type: "string" } },
});
const { ORIGIN } = process.env;

async function json(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

let day: Day;
if (ORIGIN && values.date) {
  day = { ...parseDay(await json(`${ORIGIN}/api/days/${values.date}`)), audio: {} };
} else {
  const url = values.date
    ? banidbUrlFor(values.date)
    : "https://api.banidb.com/v2/hukamnamas/today";
  const body = await json(url);
  day = dayFromBaniDb(values.date ? hukamnamaFrom(values.date, body) : (body as BaniDbHukamnama));
}
const out = JSON.stringify(day, null, 2) + "\n";
if (values.out) writeFileSync(values.out, out);
else process.stdout.write(out);
console.error(`${day.date}: shabad ${day.shabad.id}, ${day.verses.length} verses`);
