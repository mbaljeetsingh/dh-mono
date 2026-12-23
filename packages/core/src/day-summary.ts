/**
 * A day in a list: the calendar, "On this day" and the server's list of all days show each
 * day by the same line and the same words.
 */
import type { Day } from "./day.ts";
import { leadVerse } from "./rahao.ts";

export interface DaySummary {
  date: string;
  /** The line the day is shown by (`leadVerse`). */
  line: string;
  ang: number;
  raag: string;
  writer: string;
}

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
