/**
 * Where pages get their days. Everything goes through `getDay` and `getToday`, which run
 * only on the server, so moving from the fixtures to R2 (`days/YYYY-MM-DD.json`,
 * `today.json`, written by crons/poll-hukamnama.ts) changes this file and nothing else.
 */
import { type Day, parseDay } from "@dh/core";
import fixture20261201 from "@dh/core/fixtures/day-2026-12-01.json";
import { createServerFn } from "@tanstack/react-start";

// 2 Dec as the aligner left it: the day without audio, and its recitation and Katha
// timings beside it. Joined here, rather than copied into a new fixture, so the recorded
// files stay as they were written. Remove once the poll cron writes real days.
import day20261202 from "../../../tools/aligner/fixtures/day-2026-12-02.json";
import katha20261202 from "../../../tools/aligner/fixtures/katha-2026-12-02.json";
import recitation20261202 from "../../../tools/aligner/fixtures/recitation-2026-12-02.json";
import { amritsarDate } from "@/lib/amritsar-date";
import { sameDayEarlierYears } from "@/lib/on-this-day";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isDate(value: string): boolean {
  return DATE.test(value) && !Number.isNaN(Date.parse(value));
}

/** The real days we have until the poll cron writes R2. */
const fixtureDays: Day[] = [
  parseDay(fixture20261201),
  parseDay({ ...day20261202, audio: { recitation: recitation20261202, katha: katha20261202 } }),
];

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

/** A past day in a list: enough to recognise it without loading it. */
export type DaySummary = { date: string; ang: number; raag: string; firstLine: string };

function summary(day: Day): DaySummary {
  return {
    date: day.date,
    ang: day.shabad.ang,
    raag: day.shabad.raag.english,
    firstLine: day.verses[1]?.gurmukhi ?? day.verses[0]!.gurmukhi,
  };
}

/**
 * The same date in earlier years. Reads whole days for now; with R2 this becomes a small
 * index (or a D1 query) rather than one read per year.
 */
async function onThisDay(date: string, held: string[]): Promise<DaySummary[]> {
  const days = await Promise.all(sameDayEarlierYears(date, held).map(dayFor));
  return days.filter((d): d is Day => d !== null).map(summary);
}

export type DayPage = {
  day: Day;
  dates: string[];
  onThisDay: DaySummary[];
  /**
   * Whether the day was today in Amritsar when the page was rendered. Pages are cached
   * (and some prerendered), so the page re-checks the recordings in the browser with
   * `checkRecordings`; this is only the first guess.
   */
  recordingsAreToday: boolean;
};

async function page(day: Day): Promise<DayPage> {
  const dates = await datesHeld();
  return {
    day,
    dates,
    onThisDay: await onThisDay(day.date, dates),
    recordingsAreToday: amritsarDate(new Date()) === day.date,
  };
}

export const getDay = createServerFn({ method: "GET" })
  .validator((date: string) => date)
  .handler(async ({ data: date }): Promise<DayPage | null> => {
    if (!isDate(date)) return null;
    const day = await dayFor(date);
    return day ? page(day) : null;
  });

export const getToday = createServerFn({ method: "GET" }).handler(
  async (): Promise<DayPage | null> => {
    const day = await today();
    return day ? page(day) : null;
  },
);

export type RecordingCheck = {
  /** The Last-Modified of the file at each of the day's URLs right now, or null. */
  recitation: string | null;
  katha: string | null;
  /** Today's date in Amritsar, by the server's clock. */
  today: string;
};

async function lastModified(url: string | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { method: "HEAD" });
    return res.ok ? res.headers.get("last-modified") : null;
  } catch {
    return null;
  }
}

/**
 * The Last-Modified of a day's recordings, for `recordingState`. On the server because
 * SGPC sends no CORS headers, so the browser can't read them. Takes a date, not a URL, so
 * it only ever asks about the URLs in our own days. Void doesn't cache server function
 * calls, so this is fresh each time.
 */
export const checkRecordings = createServerFn({ method: "GET" })
  .validator((date: string) => date)
  .handler(async ({ data: date }): Promise<RecordingCheck | null> => {
    const day = isDate(date) ? await dayFor(date) : null;
    if (!day) return null;
    const [recitation, katha] = await Promise.all([
      lastModified(day.audio.recitation?.url),
      lastModified(day.audio.katha?.url),
    ]);
    return { recitation, katha, today: amritsarDate(new Date()) };
  });
