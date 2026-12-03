import type { Day } from "@dh/core";

/** A day in a list. `ang` and the rest are missing for a day not fetched yet. */
export type DaySummary = { date: string; ang?: number; raag?: string; firstLine?: string };

export function summary(day: Day): DaySummary {
  return {
    date: day.date,
    ang: day.shabad.ang,
    raag: day.shabad.raag.english,
    firstLine: day.verses[1]?.gurmukhi ?? day.verses[0]!.gurmukhi,
  };
}
