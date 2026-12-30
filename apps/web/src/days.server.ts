/**
 * Where the pages (through days.ts) and `/api/days` get their days. Only on the server: the
 * name keeps it, and all it imports, out of the browser's code.
 *
 * Days come from R2 (`days/YYYY-MM-DD.json`, `today.json`), written by the poll (today) and
 * `refreshDay` (past days). A past day nobody has asked for yet is built on its first view
 * with `refreshDay`, the same function the archive cron uses, so every date since 2002 can
 * be opened. Until R2 holds anything (a fresh local setup), the two recorded fixture days
 * stand in.
 */
import {
  amritsarDate,
  ARCHIVE_START,
  type Day,
  type DaySummary,
  daySummary,
  hasWrongText,
  isCalendarDate,
  parseDay,
  recordingFor,
} from "@dh/core";
import fixture20261201 from "@dh/core/fixtures/day-2026-12-01.json";

// 2 Dec as the aligner left it: the day without audio, and its recitation and Katha
// timings beside it. Joined here, rather than copied into a new fixture, so the recorded
// files stay as they were written.
import day20261202 from "../../../tools/aligner/fixtures/day-2026-12-02.json";
import katha20261202 from "../../../tools/aligner/fixtures/katha-2026-12-02.json";
import recitation20261202 from "../../../tools/aligner/fixtures/recitation-2026-12-02.json";
import { isPastDate } from "@/pipeline/archive";
import { r2 } from "@/pipeline/r2";
import { dayKey, readDay, refreshDay, TODAY_KEY } from "@/poll-hukamnama";

/** Stand-ins for a fresh local setup whose R2 is still empty. */
const fixtureDays: Day[] = [
  parseDay(fixture20261201),
  parseDay({ ...day20261202, audio: { recitation: recitation20261202, katha: katha20261202 } }),
];

/** A day we already hold, without building anything. One with the wrong text is built again. */
async function storedDay(date: string): Promise<Day | null> {
  const held = await readDay(r2, dayKey(date)).catch(() => null);
  if (held && !hasWrongText(held)) return held;
  return fixtureDays.find((d) => d.date === date) ?? null;
}

/** A day, built on first view if it's a past day nobody has opened yet. */
async function dayFor(date: string): Promise<Day | null> {
  const held = await storedDay(date);
  if (held) return held;
  if (!isPastDate(date, new Date())) return null;
  // The day today.json is on belongs to the morning poll (one writer per file), even in the
  // hours after Amritsar midnight before the poll moves on: serve what's held, build nothing.
  const today = (await readDay(r2, TODAY_KEY).catch(() => null))?.date;
  if (today && date >= today) return readDay(r2, dayKey(date)).catch(() => null);
  try {
    const result = await refreshDay(date, { fetch, store: r2, now: new Date() });
    if (!result.missing) return result.day;
  } catch {
    // BaniDB unreachable: as when it has none, below.
  }
  // BaniDB gave nothing: show the text held, wrong or cut short, over none ("not found" when
  // there is none). The next view tries again.
  return readDay(r2, dayKey(date)).catch(() => null);
}

async function today(): Promise<Day | null> {
  const held = await readDay(r2, TODAY_KEY).catch(() => null);
  return held ?? fixtureDays.toSorted((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

/** A day in a list. Everything but its date is missing for a day not fetched yet. */
export type DayRow = { date: string } & Partial<DaySummary>;

/**
 * The same date in every earlier year of the archive, newest first. Years we hold carry
 * their Rahao line; the page fetches the rest from `/api/days/<date>`, which builds each
 * one, so the list fills in as it's read and is whole from then on.
 */
async function onThisDay(date: string): Promise<DayRow[]> {
  const year = Number(date.slice(0, 4));
  const first = Number(ARCHIVE_START.slice(0, 4));
  const dates = Array.from({ length: year - first }, (_, i) => `${year - 1 - i}${date.slice(4)}`)
    // 29 Feb only exists in leap years.
    .filter(isCalendarDate);
  const days = await Promise.all(dates.map(storedDay));
  return dates.map((d, i) => (days[i] ? daySummary(days[i]) : { date: d }));
}

/** The dates that can be opened: every day of the archive, up to the newest held. */
export type DateRange = { first: string; last: string };

export type DayPage = {
  day: Day;
  range: DateRange;
  /** The same date in earlier years, newest first. */
  onThisDay: DayRow[];
};

async function page(day: Day): Promise<DayPage> {
  // The last openable date is the newest day held, not the clock's: before the morning's
  // poll, today has no Hukamnama yet and "next" or "Today" would lead nowhere.
  const last = [(await today())?.date, day.date]
    .filter((d): d is string => !!d)
    .toSorted()
    .at(-1)!;
  return { day, range: { first: ARCHIVE_START, last }, onThisDay: await onThisDay(day.date) };
}

export async function dayPage(date: string): Promise<DayPage | null> {
  if (!isCalendarDate(date)) return null;
  const day = await dayFor(date);
  return day ? page(day) : null;
}

export async function todayPage(): Promise<DayPage | null> {
  const day = await today();
  return day ? page(day) : null;
}

export type RecordingCheck = {
  /**
   * The Last-Modified of the file at each of the day's URLs right now, null if there is no
   * file, or undefined if SGPC didn't say (it refused us, or couldn't be reached).
   */
  recitation: string | null | undefined;
  katha: string | null | undefined;
  /** Today's date in Amritsar, by the server's clock. */
  today: string;
};

async function lastModified(url: string): Promise<string | null | undefined> {
  try {
    const res = await fetch(url, { method: "HEAD" });
    if (res.status === 404 || res.status === 410) return null;
    if (res.ok) return res.headers.get("last-modified") ?? undefined;
    console.log(`recordings: SGPC answered ${res.status} for ${url}`);
  } catch (error) {
    console.log(`recordings: SGPC not reached for ${url}: ${String(error)}`);
  }
  return undefined;
}

/**
 * The Last-Modified of a day's recordings, for `recordingState`. On the server because
 * SGPC sends no CORS headers, so the browser can't read them. Takes a date, not a URL, so
 * it only ever asks about the URLs of our own days. Void doesn't cache server function
 * calls, so this is fresh each time.
 */
export async function recordingCheck(date: string): Promise<RecordingCheck | null> {
  if (!isCalendarDate(date)) return null;
  // Whatever its text: a page can still show a day held with the wrong one (BaniDB down, or
  // the page cached), and its recordings are found by date alone.
  const day = (await readDay(r2, dayKey(date)).catch(() => null)) ?? (await storedDay(date));
  if (!day) return null;
  const [recitation, katha] = await Promise.all([
    // Every day has its dated files at SGPC, held in the day or not.
    lastModified(recordingFor(day, "recitation").url),
    lastModified(recordingFor(day, "katha").url),
  ]);
  return { recitation, katha, today: amritsarDate(new Date()) };
}

/** A day for the app's JSON (`/api/days/<date>`): the same lookup the pages use. */
export async function dayJson(date: string): Promise<Day | null> {
  return isCalendarDate(date) ? dayFor(date) : null;
}

export async function todayJson(): Promise<Day | null> {
  return today();
}
