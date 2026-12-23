/**
 * The day index in D1: a row per day, for the two questions that would otherwise mean opening
 * a file for every day, "what was each day of this month?" and "when else was this Hukamnama?".
 * The day files stay the record. A row is only ever made from one, and nothing but those two
 * lists reads it. Kept apart from the pure logic, like device-store.ts.
 */
import { type Day, type DaySummary, daySummary } from "@dh/core";
import { and, between, db, desc, eq, inArray, ne, sql } from "void/db";

import { dayIndex } from "../../db/schema.ts";
import { textOf } from "./timings.ts";

/** D1 caps bound parameters per statement at 100, and a row takes 6. */
const ROWS_PER_INSERT = 16;

/** Writes the days' rows, over the ones they had. */
export async function indexDays(days: readonly Day[]): Promise<void> {
  const rows = days.map((day) => ({ ...daySummary(day), verses: textOf(day) }));
  for (let i = 0; i < rows.length; i += ROWS_PER_INSERT)
    await db
      .insert(dayIndex)
      .values(rows.slice(i, i + ROWS_PER_INSERT))
      .onConflictDoUpdate({
        target: dayIndex.date,
        set: {
          verses: sql`excluded.verses`,
          line: sql`excluded.line`,
          ang: sql`excluded.ang`,
          raag: sql`excluded.raag`,
          writer: sql`excluded.writer`,
        },
      });
}

/** The other days with this day's Hukamnama, verse for verse, newest first. */
export async function sameHukamnama(date: string): Promise<string[]> {
  const its = db.select({ verses: dayIndex.verses }).from(dayIndex).where(eq(dayIndex.date, date));
  const rows = await db
    .select({ date: dayIndex.date })
    .from(dayIndex)
    .where(and(inArray(dayIndex.verses, its), ne(dayIndex.date, date)))
    .orderBy(desc(dayIndex.date));
  return rows.map((row) => row.date);
}

/** The days of a month (`2026-12`), newest first. */
export async function daysOfMonth(month: string): Promise<DaySummary[]> {
  const { date, line, ang, raag, writer } = dayIndex;
  return db
    .select({ date, line, ang, raag, writer })
    .from(dayIndex)
    .where(between(date, `${month}-01`, `${month}-31`))
    .orderBy(desc(date));
}
