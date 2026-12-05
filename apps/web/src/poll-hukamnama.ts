/**
 * Building and writing day files: BaniDB's Hukamnama, SGPC's two dated recordings and the
 * aligner's timings for them, as one Day.
 *
 * `pollHukamnama` (crons/poll-hukamnama.ts, through the morning) writes today's day and
 * `today.json`. `refreshDay` (crons/archive.ts, for past days) writes any earlier day.
 * Between them they are the only code that talks to BaniDB and the only code that writes
 * `days/<date>.json`; the archive never touches the day `today.json` is on, so each file has
 * one writer at a time. Everything else that has something for a day (the aligner's
 * timings) leaves it beside the day in R2 for these to fold in. Most runs find nothing new,
 * so they write only when the Day they build differs from what is stored.
 */
import {
  Audio,
  banidbUrlFor,
  Day,
  dayFromBaniDb,
  hukamnamaFrom,
  parseDay,
  sgpcAudioUrl,
  type BaniDbHukamnama,
} from "@dh/core";

import { amritsarDate } from "./lib/amritsar-date.ts";
import {
  hasTimings,
  KINDS,
  type Kind,
  type MergeOutcome,
  mergeTimings,
  type Timings,
  timingsKey,
} from "./pipeline/timings.ts";

export const BANIDB_TODAY = "https://api.banidb.com/v2/hukamnamas/today";

export interface DayStore {
  get(key: string): Promise<string | null>;
  put(key: string, json: string): Promise<void>;
  /** Keys under a prefix. Only the archive needs it. */
  list?(prefix: string, limit?: number): Promise<string[]>;
  delete?(key: string): Promise<void>;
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
  /** The day as stored after this run. */
  day: Day;
  /**
   * A day published on its own Amritsar date whose "Today's Hukamnama is here" hasn't been
   * queued yet (`markAlerted`). True on every poll until it is, so an alert whose queueing
   * failed after the day was written is tried again rather than lost.
   */
  firstPublished: boolean;
  /** Katha chapters are in, on the day's own date, and "Katha is ready" isn't queued yet. */
  kathaReady: boolean;
  /** What happened to each kind's uploaded timings, if there were any. */
  timings: Partial<Record<Kind, MergeOutcome>>;
}

export const dayKey = (date: string) => `days/${date}.json`;
export const TODAY_KEY = "today.json";
/** Set once a day's alert is queued. Devices are also deduped per day, so a repeat is safe. */
export const alertedKey = (alert: "hukamnama" | "katha", date: string) => `alerts/${date}/${alert}`;

export async function markAlerted(
  store: DayStore,
  alert: "hukamnama" | "katha",
  date: string,
  now: Date,
): Promise<void> {
  await store.put(alertedKey(alert, date), now.toISOString());
}

export async function pollHukamnama({ fetch, store, now }: PollDeps): Promise<PollResult> {
  const res = await fetch(BANIDB_TODAY, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`BaniDB answered ${res.status} for today's Hukamnama`);
  const fresh = dayFromBaniDb((await res.json()) as BaniDbHukamnama);

  const stored = await readDay(store, dayKey(fresh.date));
  const { day, outcomes } = await build(fresh, stored, { fetch, store, now });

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

  const onItsDay = amritsarDate(now) === day.date;
  const notYet = async (alert: "hukamnama" | "katha") =>
    (await store.get(alertedKey(alert, day.date))) === null;
  return {
    date: day.date,
    wrote,
    day,
    firstPublished: onItsDay && day.publishedAt !== undefined && (await notYet("hukamnama")),
    kathaReady: onItsDay && hasTimings(day.audio.katha) && (await notYet("katha")),
    timings: outcomes,
  };
}

export type RefreshResult =
  | { date: string; missing: true }
  | { date: string; missing: false; day: Day; wrote: boolean; timings: PollResult["timings"] };

/**
 * A past day, built and written the same way as today's: BaniDB's text for that date, its
 * dated recordings, and any timings uploaded for them. Never writes `today.json`. BaniDB has
 * no Hukamnama for a few dates; those come back as `missing`.
 */
export async function refreshDay(date: string, deps: PollDeps): Promise<RefreshResult> {
  const { fetch, store } = deps;
  const stored = await readDay(store, dayKey(date));
  const res = await fetch(banidbUrlFor(date), { headers: { accept: "application/json" } });
  if (res.status === 404) return { date, missing: true };
  if (!res.ok) throw new Error(`BaniDB answered ${res.status} for ${date}`);
  const body = hukamnamaFrom(date, await res.json());
  if (!body.shabads?.length) return { date, missing: true };

  const { day, outcomes } = await build(dayFromBaniDb(body), stored, deps);
  const changed = !stored || JSON.stringify(stored) !== JSON.stringify(day);
  if (changed) await store.put(dayKey(day.date), JSON.stringify(day));
  return { date, missing: false, day, wrote: changed, timings: outcomes };
}

/** The day from BaniDB's text plus what we know of its recordings and timings. */
async function build(
  fresh: Day,
  stored: Day | null,
  { fetch, store, now }: PollDeps,
): Promise<{ day: Day; outcomes: Partial<Record<Kind, MergeOutcome>> }> {
  const [recitation, katha] = await Promise.all(
    KINDS.map((kind) => lastModified(fetch, sgpcAudioUrl(fresh.date, kind))),
  );
  // Timings name verses by their place in the text, so they go when BaniDB's text changes.
  const ids = (day: Day) => day.verses.map((v) => v.id).join(",");
  const corrected = stored !== null && ids(stored) !== ids(fresh);
  if (corrected)
    await Promise.all(KINDS.map(async (kind) => store.delete?.(timingsKey(fresh.date, kind))));
  const storedAudio = (kind: Kind): Audio | undefined => {
    const audio = stored?.audio[kind];
    return audio && corrected ? { url: audio.url, lastModified: audio.lastModified } : audio;
  };
  const built = Day.parse({
    ...fresh,
    // When we first saw it. Kept from the stored day so a re-poll is not a change; only
    // set on the Amritsar day itself, so an early poll that still gets yesterday's
    // Hukamnama, or a past day filled in later, is not stamped with this moment.
    publishedAt: stored
      ? stored.publishedAt
      : amritsarDate(now) === fresh.date
        ? now.toISOString()
        : undefined,
    audio: {
      recitation: audioFor(
        sgpcAudioUrl(fresh.date, "recitation"),
        recitation ?? null,
        storedAudio("recitation"),
      ),
      katha: audioFor(sgpcAudioUrl(fresh.date, "katha"), katha ?? null, storedAudio("katha")),
    },
  });
  return mergeTimings(built, await readTimings(store, built.date));
}

/** The aligner's uploads for a date, each parsed; a missing or unreadable one is left out. */
async function readTimings(store: DayStore, date: string): Promise<Timings> {
  const timings: Timings = {};
  await Promise.all(
    KINDS.map(async (kind) => {
      const raw = await store.get(timingsKey(date, kind));
      if (raw === null) return;
      try {
        timings[kind] = Audio.parse(JSON.parse(raw));
      } catch {
        // The upload endpoint validates before storing, so this is a damaged object: skip it.
      }
    }),
  );
  return timings;
}

/**
 * The day's recording of one kind. Its dated file at SGPC is the day's for good, but SGPC
 * uploads it some time in the morning and now and then uploads it again, so Last-Modified
 * says which file we have. When it is the file already stored, the stored entry is kept
 * whole: the aligner's line timings and chapters belong to exactly that file. When SGPC has
 * nothing yet (or can't be reached), whatever was stored stays.
 */
function audioFor(
  url: string,
  modified: string | null,
  stored: Audio | undefined,
): Audio | undefined {
  if (!modified) return stored;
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

export async function readDay(store: DayStore, key: string): Promise<Day | null> {
  const raw = await store.get(key);
  if (raw === null) return null;
  try {
    return parseDay(JSON.parse(raw));
  } catch {
    // An unreadable file is replaced by a good one rather than blocking the poll.
    return null;
  }
}
