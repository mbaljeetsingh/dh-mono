/**
 * Building and writing day files: the Hukamnama's text from BaniDB, SGPC's two dated
 * recordings and the aligner's timings for them, as one Day.
 *
 * Which shabads are today's comes from SGPC when it can say (`fromSgpc`): SGPC publishes
 * the Hukamnama, and BaniDB has been hours late, wrong or short (see sgpc-hukamnama.ts in
 * @dh/core). The shabads it settles on are kept at `sgpc/<date>`, so neither a later poll
 * asking BaniDB nor the archive rebuilding the day puts BaniDB's choice back.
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
  amritsarDate,
  angLines,
  Audio,
  banidbAngUrl,
  banidbShabadsUrl,
  banidbUrlFor,
  Day,
  dayFromBaniDb,
  hukamnamaFrom,
  isSgpcText,
  matchSgpc,
  parseDay,
  parsePick,
  picked,
  pickedShabads,
  type ShabadPick,
  parseSgpcHukamnama,
  SGPC_HUKAMNAMA_URL,
  sgpcAudioUrl,
  sgpcHukamnamaRequest,
  shabadsAsHukamnama,
  type BaniDbHukamnama,
} from "@dh/core";

import { checkedFile } from "./lib/recording.ts";
import {
  hasTimings,
  KINDS,
  type Kind,
  type MergeOutcome,
  mergeTimings,
  type Timings,
  timingsKey,
  type Upload,
} from "./pipeline/timings.ts";

export const BANIDB_TODAY = "https://api.banidb.com/v2/hukamnamas/today";

export interface DayStore {
  get(key: string): Promise<string | null>;
  put(key: string, json: string): Promise<void>;
  /** Keys under a prefix. Only the archive needs it. */
  list?(prefix: string, limit?: number): Promise<string[]>;
  delete?(key: string): Promise<void>;
  /** Writes the days' rows in the day index (src/pipeline/day-index.ts). */
  index?(days: readonly Day[]): Promise<void>;
}

export interface PollDeps {
  fetch: typeof globalThis.fetch;
  store: DayStore;
  now: Date;
}

export interface PollResult {
  date: string;
  /** Where today's shabads were settled this run: SGPC's text, or BaniDB's Hukamnama. */
  source: "sgpc" | "banidb";
  /** Keys written this run; empty when nothing changed. */
  wrote: string[];
  /** The day as stored after this run. */
  day: Day;
  /**
   * A day published on its own Amritsar date whose morning alert hasn't been
   * queued yet (`markAlerted`). True on every poll until it is, so an alert whose queueing
   * failed after the day was written is tried again rather than lost.
   */
  firstPublished: boolean;
  /** Katha chapters are in, on the day's own date, and "Katha is ready" isn't queued yet. */
  kathaReady: boolean;
  /** What happened to each kind's uploaded timings, if there were any. */
  timings: Partial<Record<Kind, MergeOutcome>>;
  /**
   * Recordings the day has none of because SGPC wouldn't tell our server (`lastModified`):
   * there may be one, and align.yml looks for itself (`requestAlignments`).
   */
  unanswered: Kind[];
}

export const dayKey = (date: string) => `days/${date}.json`;
/** The shabads (or stretch of them) SGPC's text matched for a date, as JSON: that day's text for good. */
export const sgpcKey = (date: string) => `sgpc/${date}`;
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
  const sgpc = await fromSgpc({ fetch, store, now });
  const source = sgpc ? "sgpc" : "banidb";
  const fresh = sgpc ?? (await fromBaniDb({ fetch, store, now }));

  const stored = await readDay(store, dayKey(fresh.date));
  const { day, outcomes, unanswered } = await build(fresh, stored, { fetch, store, now });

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

  await indexDay(store, day);

  const onItsDay = amritsarDate(now) === day.date;
  const notYet = async (alert: "hukamnama" | "katha") =>
    (await store.get(alertedKey(alert, day.date))) === null;
  return {
    date: day.date,
    source,
    wrote,
    day,
    firstPublished: onItsDay && day.publishedAt !== undefined && (await notYet("hukamnama")),
    kathaReady: onItsDay && hasTimings(day.audio.katha) && (await notYet("katha")),
    timings: outcomes,
    unanswered,
  };
}

export type RefreshResult =
  | { date: string; missing: true }
  | ({ date: string; missing: false; day: Day; wrote: boolean } & Pick<
      PollResult,
      "timings" | "unanswered"
    >);

/**
 * A past day, built and written the same way as today's: BaniDB's text for that date (or
 * for the shabads SGPC settled, `sgpc/<date>`, when the poll took the day from SGPC), its
 * dated recordings, and any timings uploaded for them. Never writes `today.json`. BaniDB has
 * no Hukamnama for a few dates; those come back as `missing`.
 */
export async function refreshDay(date: string, deps: PollDeps): Promise<RefreshResult> {
  const { fetch, store } = deps;
  const stored = await readDay(store, dayKey(date));
  // A day the poll took from SGPC keeps SGPC's shabads, not BaniDB's for that date.
  const settled = await sgpcShabads(store, date);
  const url = settled ? banidbShabadsUrl(pickedShabads(settled)) : banidbUrlFor(date);
  const res = await fetch(url, {
    headers: { accept: "application/json" },
    // A reader may be waiting, with the day's old text to show if this gives up (days.server.ts).
    signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
  });
  // For SGPC's shabads, a 404 is a missing shabad, not a date with no Hukamnama: retried.
  if (res.status === 404 && !settled) return { date, missing: true };
  if (!res.ok) throw new Error(`BaniDB answered ${res.status} for ${date}`);
  const json: unknown = await res.json();
  const body = settled
    ? picked(shabadsAsHukamnama(date, json), settled)
    : hukamnamaFrom(date, json);
  if (!body.shabads?.length) return { date, missing: true };

  const { day, outcomes, unanswered } = await build(dayFromBaniDb(body), stored, deps);
  const changed = !stored || JSON.stringify(stored) !== JSON.stringify(day);
  if (changed) await store.put(dayKey(day.date), JSON.stringify(day));
  await indexDay(store, day);
  return { date, missing: false, day, wrote: changed, timings: outcomes, unanswered };
}

/**
 * The day's row in the day index. Written on every run, changed or not, so one that failed is
 * made good by the next. Only two lists read it, so a failure is logged: the day, its page and
 * the morning's alert must not fail with it.
 */
async function indexDay(store: DayStore, day: Day): Promise<void> {
  try {
    await store.index?.([day]);
  } catch (error) {
    console.error(`day index: ${day.date} not written`, error);
  }
}

/**
 * Today's Hukamnama as SGPC has it, in BaniDB's text, or null when SGPC can't say: not out
 * yet, unreachable, or a text that doesn't match BaniDB cleanly. Any failure here only
 * means asking BaniDB instead, so it is logged and never thrown.
 */
async function fromSgpc({ fetch, store, now }: PollDeps): Promise<Day | null> {
  const date = amritsarDate(now);
  try {
    // A hung request must not hold the poll: BaniDB is asked once this gives up.
    const res = await fetch(SGPC_HUKAMNAMA_URL, {
      ...sgpcHukamnamaRequest(date),
      signal: AbortSignal.timeout(SGPC_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`SGPC answered ${res.status}`);
    const sgpc = parseSgpcHukamnama(await res.json());
    if (sgpc?.date !== date) return null;

    // Most polls find the day already built from this text: no lookup needed. Only a day
    // whose shabads were settled here, so a day built from BaniDB's same text still gets
    // its sgpc/<date> once.
    const stored = await readDay(store, dayKey(date));
    if (stored && (await sgpcShabads(store, date)) && isSgpcText(sgpc, stored.verses))
      return stored;

    const pages = await Promise.all(
      [sgpc.ang - 1, sgpc.ang, sgpc.ang + 1].map(async (ang) => {
        if (ang < 1 || ang > LAST_ANG) return [];
        const page = await fetch(banidbAngUrl(ang), banidbRequest());
        if (!page.ok) throw new Error(`BaniDB answered ${page.status} for Ang ${ang}`);
        return angLines(await page.json());
      }),
    );
    const pick = matchSgpc(sgpc, pages.flat());
    if (!pick) {
      console.warn(`poll-hukamnama: SGPC's ${date} (Ang ${sgpc.ang}) matches no shabads cleanly`);
      return null;
    }
    const ids = pickedShabads(pick).join(",");
    const shabads = await fetch(banidbShabadsUrl(pickedShabads(pick)), banidbRequest());
    if (!shabads.ok) throw new Error(`BaniDB answered ${shabads.status} for shabads ${ids}`);
    const day = dayFromBaniDb(picked(shabadsAsHukamnama(date, await shabads.json()), pick));
    if (!isSgpcText(sgpc, day.verses)) throw new Error(`shabads ${ids} aren't SGPC's text`);
    await store.put(sgpcKey(date), JSON.stringify(pick));
    return day;
  } catch (error) {
    console.warn(`poll-hukamnama: SGPC's Hukamnama for ${date} not used`, error);
    return null;
  }
}

/** Each of fromSgpc's requests; the poll runs every 2 minutes and has BaniDB to fall back on. */
const SGPC_TIMEOUT_MS = 8000;
/**
 * BaniDB for a past day: it took 5 s on 29 Dec 2026. Shorter than the app waits for the site
 * (15 s, apps/mobile/src/utils/days.ts), so the day's old text still reaches the phone.
 */
const REFRESH_TIMEOUT_MS = 10_000;
const LAST_ANG = 1430;
const banidbRequest = (): RequestInit => ({
  headers: { accept: "application/json" },
  signal: AbortSignal.timeout(SGPC_TIMEOUT_MS),
});

/**
 * BaniDB's latest Hukamnama, for when SGPC can't say. A day whose shabads SGPC settled
 * keeps them: on the next morning, before SGPC has the new day, BaniDB answers with that
 * day, perhaps with its own (7 Dec 2026's without the pauri).
 */
async function fromBaniDb({ fetch, store, now }: PollDeps): Promise<Day> {
  const res = await fetch(BANIDB_TODAY, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`BaniDB answered ${res.status} for today's Hukamnama`);
  const day = dayFromBaniDb((await res.json()) as BaniDbHukamnama);
  // SGPC failing once after today's day is written must not send the poll back to BaniDB's
  // older day (8 Dec 2026 lagged hours): today's aligner, Katha and timings work on today's.
  const today = amritsarDate(now);
  if (day.date < today) {
    const held = await readDay(store, dayKey(today));
    if (held) return held;
  }
  if (!(await sgpcShabads(store, day.date))) return day;
  const stored = await readDay(store, dayKey(day.date));
  return stored ? { ...day, shabad: stored.shabad, verses: stored.verses } : day;
}

async function sgpcShabads(store: DayStore, date: string): Promise<ShabadPick | null> {
  const raw = await store.get(sgpcKey(date));
  try {
    return raw === null ? null : parsePick(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** The day's text (from BaniDB) plus what we know of its recordings and timings. */
async function build(
  fresh: Day,
  stored: Day | null,
  { fetch, store, now }: PollDeps,
): Promise<{ day: Day; outcomes: Partial<Record<Kind, MergeOutcome>>; unanswered: Kind[] }> {
  const [recitation, katha] = await Promise.all(
    KINDS.map(async (kind) =>
      checkedFile(fresh.date, kind, await lastModified(fetch, sgpcAudioUrl(fresh.date, kind))),
    ),
  );
  // Timings name verses by their place in the text, so they go when the text changes (BaniDB
  // corrects it, or SGPC's shabads replace BaniDB's).
  const ids = (day: Day) => day.verses.map((v) => v.id).join(",");
  const corrected = stored !== null && ids(stored) !== ids(fresh);
  if (corrected)
    await Promise.all(KINDS.map(async (kind) => store.delete?.(timingsKey(fresh.date, kind))));
  const storedAudio = (kind: Kind): Audio | undefined => {
    const audio = stored?.audio[kind];
    return audio && corrected ? { url: audio.url, lastModified: audio.lastModified } : audio;
  };
  const uploads = await readTimings(store, fresh.date);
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
        recitation,
        storedAudio("recitation"),
        uploads.recitation,
      ),
      katha: audioFor(
        sgpcAudioUrl(fresh.date, "katha"),
        katha,
        storedAudio("katha"),
        uploads.katha,
      ),
    },
  });
  const { day, outcomes } = mergeTimings(built, uploads);
  const said = { recitation, katha };
  const unanswered = KINDS.filter((kind) => said[kind] === undefined && !day.audio[kind]);
  return { day, outcomes, unanswered };
}

/** The aligner's uploads for a date, each parsed; a missing or unreadable one is left out. */
async function readTimings(store: DayStore, date: string): Promise<Timings> {
  const timings: Timings = {};
  await Promise.all(
    KINDS.map(async (kind) => {
      const raw = await store.get(timingsKey(date, kind));
      if (raw === null) return;
      try {
        const parsed: unknown = JSON.parse(raw);
        const { text } = parsed as { text?: unknown };
        timings[kind] = { ...Audio.parse(parsed), ...(typeof text === "string" && { text }) };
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
 * nothing yet, whatever was stored stays. When SGPC won't say, it is the file align.yml
 * downloaded, which its upload names (SGPC still answers GitHub), unless what's stored has
 * its timings or is as new.
 */
function audioFor(
  url: string,
  modified: string | null | undefined,
  stored: Audio | undefined,
  upload: Upload | undefined,
): Audio | undefined {
  if (modified === undefined && upload?.lastModified && !hasTimings(stored)) {
    const known = Date.parse(stored?.lastModified ?? "");
    if (!(known >= Date.parse(upload.lastModified))) modified = upload.lastModified;
  }
  if (!modified) return stored;
  if (stored?.lastModified && Date.parse(stored.lastModified) === Date.parse(modified))
    return stored;
  return { url, lastModified: modified };
}

/**
 * The Last-Modified of a file at SGPC as ISO 8601, null if there is no file, or undefined if
 * SGPC didn't say: it refused us (403 to everything from our server since 30 Dec 2026), or
 * couldn't be reached. Never throws: that must not stop the text from being published.
 */
export async function lastModified(
  fetch: typeof globalThis.fetch,
  url: string,
): Promise<string | null | undefined> {
  try {
    const res = await fetch(url, { method: "HEAD" });
    if (res.status === 404 || res.status === 410) return null;
    const time = Date.parse((res.ok && res.headers.get("last-modified")) || "");
    if (!Number.isNaN(time)) return new Date(time).toISOString();
    console.log(`recordings: SGPC answered ${res.status} for ${url}`);
  } catch (error) {
    console.log(`recordings: SGPC not reached for ${url}: ${String(error)}`);
  }
  return undefined;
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
