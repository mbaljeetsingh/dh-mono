/**
 * Builds fixtures/sgpc-days.json: for a few real days, SGPC's Hukamnama (trimmed to the
 * fields we read) and BaniDB's lines for the Ang before, the Ang itself and the next, the
 * input to `matchSgpc`. The days are the ones that taught the matcher something: spelling
 * differences, a two-Ang shabad, eight shabads across two Angs, a Vaar BaniDB has only part
 * of, and stretches of long banis: Sidh Gosht from inside one of BaniDB's blocks, Oankar and
 * Anand Sahib, each one shabad in BaniDB.
 *
 *   vpx packages/core/scripts/make-sgpc-fixture.ts
 */
import { writeFileSync } from "node:fs";
import { angLines, banidbAngUrl, SGPC_HUKAMNAMA_URL, sgpcHukamnamaRequest } from "../src/index.ts";

const DATES = [
  "2013-11-15",
  "2023-09-28",
  "2026-11-04",
  "2026-11-07",
  "2026-11-10",
  "2026-11-15",
  "2026-11-24",
  "2026-11-29",
  "2026-12-01",
  "2026-12-06",
  "2026-12-07",
  "2026-12-08",
];

const json = async (url: string, init?: RequestInit) => {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json() as Promise<{ supported?: boolean; hukamnama?: Record<string, unknown> }>;
};

const days: Record<string, unknown> = {};
for (const date of DATES) {
  const { supported, hukamnama: h } = await json(SGPC_HUKAMNAMA_URL, sgpcHukamnamaRequest(date));
  const ang = Number(h?.ang);
  const pages = await Promise.all(
    [ang - 1, ang, ang + 1].map(async (a) => angLines(await json(banidbAngUrl(a)))),
  );
  days[date] = {
    sgpc: { supported, hukamnama: { date: h?.date, ang: h?.ang, ghukamnama: h?.ghukamnama } },
    lines: pages.flat(),
  };
  console.log(`${date}: Ang ${ang}, ${pages.flat().length} lines`);
}
writeFileSync(
  new URL("../fixtures/sgpc-days.json", import.meta.url),
  JSON.stringify(days, null, 1) + "\n",
);
