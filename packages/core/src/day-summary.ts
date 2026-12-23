/**
 * A day in a list: the calendar, "On this day" and the server's list of all days show each
 * day by the same line and the same words.
 */
import { z } from "zod";

import type { Day } from "./day.ts";
import { leadVerse } from "./rahao.ts";

export const DaySummary = z.object({
  date: z.string(),
  /** The line the day is shown by (`leadVerse`). */
  line: z.string(),
  ang: z.number().int(),
  raag: z.string(),
  writer: z.string(),
});
export type DaySummary = z.infer<typeof DaySummary>;

/** `/api/months/<YYYY-MM>`: the month's days, newest first. */
export const MonthDays = z.array(DaySummary);
/** `/api/days/<date>/same`: the other days with that day's Hukamnama, newest first. */
export const SameDays = z.array(z.string());

export function daySummary({ date, shabad, verses }: Day): DaySummary {
  return {
    date,
    line: verses[leadVerse(verses)]!.gurmukhi,
    ang: shabad.ang,
    raag: shabad.raag.english,
    writer: shabad.writer.english,
  };
}

/** "Ang 666 · Dhanaasree · Guru Amar Daas Ji". */
export function summaryDetail({ ang, raag, writer }: DaySummary): string {
  return `Ang ${ang} · ${raag.replace(/^Raag /, "")} · ${writer}`;
}
