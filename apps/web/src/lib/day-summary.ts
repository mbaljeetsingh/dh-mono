import type { Day } from "@dh/core";

import { rahaoVerses } from "@/lib/shabad";

/** Opening lines that aren't Gurbani's text: the Raag/Mahalla heading (ਧਨਾਸਰੀ ਛੰਤ ਮਹਲਾ ੪ ਘਰੁ ੧) and ੴ. */
const OPENING = /ਮਹਲਾ|ਮਃ|ੴ|ਸਲੋਕੁ|ਸਲੋਕ/;
const PADA_END = /॥[੦-੯]+॥\s*$/;

/** A day in a list. `ang` and the rest are missing for a day not fetched yet. */
export type DaySummary = { date: string; ang?: number; raag?: string; line?: string };

/** A day by its Rahao line, the shabad's central thought, else its first line after the headings. */
export function summary(day: Day): DaySummary {
  const rahao = Math.min(...rahaoVerses(day.verses));
  let first = 0;
  while (
    first < day.verses.length - 1 &&
    OPENING.test(day.verses[first]!.gurmukhi) &&
    !PADA_END.test(day.verses[first]!.gurmukhi)
  )
    first++;
  return {
    date: day.date,
    ang: day.shabad.ang,
    raag: day.shabad.raag.english,
    line: day.verses[Number.isFinite(rahao) ? rahao : first]!.gurmukhi,
  };
}
