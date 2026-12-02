/**
 * Where pages get their days. Everything goes through `getDay` and `getToday`, which run
 * only on the server, so moving from the fixture to R2 (`days/YYYY-MM-DD.json`,
 * `today.json`, written by crons/poll-hukamnama.ts) changes this file and nothing else.
 */
import { type Day, parseDay } from "@dh/core";
import fixture20261201 from "@dh/core/fixtures/day-2026-12-01.json";
import { createServerFn } from "@tanstack/react-start";

import { amritsarDate } from "@/lib/amritsar-date";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isDate(value: string): boolean {
  return DATE.test(value) && !Number.isNaN(Date.parse(value));
}

/** The real days we have until the poll cron writes R2. */
const fixtureDays: Day[] = [parseDay(fixture20261201)];

async function dayFor(date: string): Promise<Day | null> {
  return fixtureDays.find((d) => d.date === date) ?? null;
}

/** The newest day we hold: what `today.json` will mean once R2 is the source. */
async function today(): Promise<Day | null> {
  return fixtureDays.toSorted((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

async function datesHeld(): Promise<string[]> {
  return fixtureDays.map((d) => d.date).toSorted();
}

export type DayPage = {
  day: Day;
  dates: string[];
  /**
   * Whether the recordings at the day's URLs are this day's. SGPC overwrites the same MP3
   * URLs every morning, so on any other Amritsar date the file there belongs to another
   * day; pages then offer no player rather than the wrong recording. Pages are cached for
   * at most an hour, and SGPC replaces the files hours after midnight IST, so a cached
   * "true" cannot outlive its recording.
   */
  recordingsAreToday: boolean;
};

function page(day: Day, dates: string[]): DayPage {
  return { day, dates, recordingsAreToday: amritsarDate(new Date()) === day.date };
}

export const getDay = createServerFn({ method: "GET" })
  .validator((date: string) => date)
  .handler(async ({ data: date }): Promise<DayPage | null> => {
    if (!isDate(date)) return null;
    const day = await dayFor(date);
    return day ? page(day, await datesHeld()) : null;
  });

export const getToday = createServerFn({ method: "GET" }).handler(
  async (): Promise<DayPage | null> => {
    const day = await today();
    return day ? page(day, await datesHeld()) : null;
  },
);
