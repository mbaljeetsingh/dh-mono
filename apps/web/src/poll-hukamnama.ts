/**
 * The morning poll: BaniDB's Hukamnama plus SGPC's two recordings, as one Day.
 *
 * The cron in crons/poll-hukamnama.ts calls this every two minutes through the morning
 * window. It is the only code that talks to BaniDB. Most runs find nothing new, so it
 * writes only when the Day it builds differs from what is stored.
 */
import { type Audio, Day, dayFromBaniDb, parseDay, type BaniDbHukamnama } from "@dh/core";

export const BANIDB_TODAY = "https://api.banidb.com/v2/hukamnamas/today";
/** SGPC overwrites these same two URLs every morning, so their Last-Modified tells the days apart. */
export const RECITATION_URL = "https://hs.sgpc.net/uploadhukamnama/hukamnama.mp3";
export const KATHA_URL = "https://hs.sgpc.net/uploadkatha/katha.mp3";

export interface DayStore {
  get(key: string): Promise<string | null>;
  put(key: string, json: string): Promise<void>;
}

export interface PollDeps {
  fetch: typeof globalThis.fetch;
  store: DayStore;
  now: Date;
}

export interface PollResult {
  date: string;
  /** Keys written this run; empty when nothing changed. */
  wrote: string[];
}

export const dayKey = (date: string) => `days/${date}.json`;
export const TODAY_KEY = "today.json";

export async function pollHukamnama({ fetch, store, now }: PollDeps): Promise<PollResult> {
  const res = await fetch(BANIDB_TODAY, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`BaniDB answered ${res.status} for today's Hukamnama`);
  const fresh = dayFromBaniDb((await res.json()) as BaniDbHukamnama);

  const [stored, recitation, katha] = await Promise.all([
    readDay(store, dayKey(fresh.date)),
    lastModified(fetch, RECITATION_URL),
    lastModified(fetch, KATHA_URL),
  ]);

  const day = Day.parse({
    ...fresh,
    // When we first saw it. Kept from the stored day so a re-poll is not a change; only
    // set on the Amritsar day itself, so an early poll that still gets yesterday's
    // Hukamnama does not stamp it with this morning's time.
    publishedAt: stored
      ? stored.publishedAt
      : amritsarDate(now) === fresh.date
        ? now.toISOString()
        : undefined,
    audio: {
      recitation: audioFor(fresh.date, RECITATION_URL, recitation, stored?.audio.recitation),
      katha: audioFor(fresh.date, KATHA_URL, katha, stored?.audio.katha),
    },
  });

  const json = JSON.stringify(day);
  const wrote: string[] = [];
  if (!stored || JSON.stringify(stored) !== json) {
    await store.put(dayKey(day.date), json);
    wrote.push(dayKey(day.date));
  }

  const today = await readDay(store, TODAY_KEY);
  // Never move today.json back to an older day, and skip the write when it already matches.
  if (!today || (today.date <= day.date && JSON.stringify(today) !== json)) {
    await store.put(TODAY_KEY, json);
    wrote.push(TODAY_KEY);
  }

  return { date: day.date, wrote };
}

/**
 * The recording for this day, if the file at the URL is this day's.
 *
 * SGPC replaces the file in the morning, sometimes well after BaniDB has the text, so a
 * Last-Modified outside the Hukamnama's own Amritsar day means the URL still holds another
 * day's recording. When the file is the one already stored, the stored entry is kept whole:
 * the aligner's line timings and chapters belong to exactly that file.
 */
function audioFor(
  date: string,
  url: string,
  modified: string | null,
  stored: Audio | undefined,
): Audio | undefined {
  if (!modified || amritsarDate(new Date(modified)) !== date) return stored;
  if (stored?.lastModified && Date.parse(stored.lastModified) === Date.parse(modified))
    return stored;
  return { url, lastModified: modified };
}

/** The file's Last-Modified as ISO 8601, or null if SGPC did not answer usefully. */
async function lastModified(fetch: typeof globalThis.fetch, url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { method: "HEAD" });
    const header = res.ok ? res.headers.get("last-modified") : null;
    const time = header ? Date.parse(header) : Number.NaN;
    return Number.isNaN(time) ? null : new Date(time).toISOString();
  } catch {
    // A recording being unreachable must not stop the text from being published.
    return null;
  }
}

async function readDay(store: DayStore, key: string): Promise<Day | null> {
  const raw = await store.get(key);
  if (raw === null) return null;
  try {
    return parseDay(JSON.parse(raw));
  } catch {
    // An unreadable file is replaced by a good one rather than blocking the poll.
    return null;
  }
}

/** The calendar date in Amritsar (IST, UTC+5:30, no daylight saving) at an instant. */
export function amritsarDate(at: Date): string {
  return new Date(at.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}
