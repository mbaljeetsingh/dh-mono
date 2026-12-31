/**
 * Past days: their text, their dated recordings and their read-along timings.
 *
 * Every past day has its own recordings at SGPC (`@dh/core`'s `sgpcAudioUrl`), so past days
 * play like today and can be aligned at any time. Work arrives as markers in R2, one key per
 * date under a prefix that says why:
 *
 *   pending/align/<date>  someone opened the day, or the nightly sweep reached it: build
 *                         the day and start the aligner for recordings without timings
 *   pending/merge/<date>  the aligner uploaded timings: fold them into the day
 *   pending/text/<date>   backfill: write the day's text (and recordings), nothing more
 *
 * `processPending` (crons/archive.ts, every 10 minutes) works through them in that order,
 * newest dates first, with "align" held to `ALIGN_SLOTS` a run so it can't starve the rest.
 * One date failing (BaniDB answering 500, GitHub refusing a dispatch) is logged and skipped,
 * never the end of the run. It writes days only through `refreshDay`, and never the day
 * `today.json` is on: that day belongs to the morning poll.
 */
import { amritsarDate, ARCHIVE_START, type Day, hasWrongText, isCalendarDate } from "@dh/core";

import {
  dayKey,
  type DayStore,
  type PollDeps,
  readDay,
  refreshDay,
  TODAY_KEY,
} from "../poll-hukamnama.ts";
import { type Dispatch, lookedEnough, requestAlignments } from "./align-trigger.ts";
import { hasTimings, KINDS } from "./timings.ts";

export const REASONS = ["align", "merge", "text"] as const;
export type Reason = (typeof REASONS)[number];

export const pendingKey = (reason: Reason, date: string) => `pending/${reason}/${date}`;

/** Days to fill in each run; each is one BaniDB call and two HEADs to SGPC. */
const PER_RUN = 20;
/**
 * Of those, at most this many "align" markers. Markers waiting on the aligner are looked at
 * again every run for a day, so without a cap a burst of opened days would take every slot
 * and uploaded timings ("merge") and the backfill ("text") would wait behind them.
 */
const ALIGN_SLOTS = 8;
/** Days to start the aligner for each run, so a burst of requests can't flood GitHub. */
const ALIGN_PER_RUN = 4;
/**
 * An "align" marker waits this long for its timings, then is dropped (the sweep comes back).
 * Any marker whose date keeps failing is dropped after the same time.
 */
const PATIENCE_MS = 24 * 60 * 60 * 1000;

export interface ArchiveDeps extends PollDeps {
  store: Required<DayStore>;
  dispatch?: Dispatch;
}

/**
 * Ask for a date to be worked on. Asking again keeps the first time asked, so the patience
 * below runs from it: re-posting a date can't keep a marker alive for ever.
 */
export async function markPending(
  store: Pick<DayStore, "get" | "put">,
  reason: Reason,
  date: string,
  now: Date,
): Promise<void> {
  const key = pendingKey(reason, date);
  if ((await store.get(key)) !== null) return;
  await store.put(key, now.toISOString());
}

/** Whether a date can be asked for: inside BaniDB's archive and before today in Amritsar. */
export function isPastDate(date: string, now: Date): boolean {
  return isCalendarDate(date) && date >= ARCHIVE_START && date < amritsarDate(now);
}

export type Processed = { date: string; reason: Reason; outcome: string };

export async function processPending(deps: ArchiveDeps): Promise<Processed[]> {
  const { store, now } = deps;
  const today = (await readDay(store, TODAY_KEY))?.date ?? amritsarDate(now);
  const done: Processed[] = [];
  let aligned = 0;

  for (const reason of REASONS) {
    const keys = await store.list(`pending/${reason}/`, 1000);
    const dates = keys
      .map((k) => k.slice(`pending/${reason}/`.length))
      .filter((d) => d < today)
      .toSorted()
      .toReversed();
    let taken = 0;
    for (const date of dates) {
      if (done.length >= PER_RUN) return done;
      if (reason === "align" && taken >= ALIGN_SLOTS) break;
      taken++;
      const key = pendingKey(reason, date);
      try {
        done.push({ date, reason, outcome: await processOne(reason, date, key) });
      } catch (error) {
        const since = Date.parse((await store.get(key)) ?? "");
        const stale = !isCalendarDate(date) || !(now.getTime() - since <= PATIENCE_MS);
        if (stale) await store.delete(key);
        done.push({
          date,
          reason,
          outcome: `failed${stale ? ", dropped" : ""}: ${String(error)}`,
        });
      }
    }
  }
  return done;

  async function processOne(reason: Reason, date: string, key: string): Promise<string> {
    const result = await refreshDay(date, deps);
    if (result.missing) {
      await store.delete(key);
      return "BaniDB has no Hukamnama";
    }
    if (reason !== "align") {
      await store.delete(key);
      return result.wrote ? "written" : "unchanged";
    }
    const { day, unanswered } = result;
    // "align": finished once every recording the day has is timed, and those SGPC won't tell
    // our server about have been looked for. A few days in a hundred lack one: kept a day, they
    // would hold the slots of days that can be timed. An upload still to come merges by itself.
    const looked = await Promise.all(unanswered.map((kind) => lookedEnough(day, kind, store)));
    if (allTimed(day) && looked.every(Boolean)) {
      await store.delete(key);
      return unanswered.length ? `no ${unanswered.join(", ")} found` : "timed";
    }
    const since = Date.parse((await store.get(key)) ?? "");
    if (!Number.isNaN(since) && now.getTime() - since > PATIENCE_MS) {
      await store.delete(key);
      return "gave up waiting for timings";
    }
    if (!deps.dispatch || aligned >= ALIGN_PER_RUN) return "waiting";
    // Counted before dispatching: if one kind starts and the next throws, the date still
    // used its share of the budget.
    aligned++;
    const started = await requestAlignments(day, store, deps.dispatch, now, unanswered);
    if (!started.length) aligned--;
    return started.length ? `aligning ${started.join(", ")}` : "waiting";
  }
}

/** Every recording the day has carries its timings (a day with none counts as timed). */
function allTimed(day: Day): boolean {
  return KINDS.every((kind) => !day.audio[kind] || hasTimings(day.audio[kind]));
}

const ALIGN_CURSOR = "sweep/align-next";
const TEXT_CURSOR = "sweep/text-next";
/** Past days to align each night, newest first, as kp-mono's nightly scan does. */
const ALIGN_PER_NIGHT = 8;
/** Past days to backfill as text each night. */
const TEXT_PER_NIGHT = 200;

/**
 * The nightly sweep: queue the next past days for aligning and for text, walking back from
 * yesterday to the start of the archive, and remember where it stopped.
 */
export async function sweep(store: Pick<DayStore, "get" | "put">, now: Date): Promise<number> {
  let queued = 0;
  for (const [cursor, reason, count] of [
    [ALIGN_CURSOR, "align", ALIGN_PER_NIGHT],
    [TEXT_CURSOR, "text", TEXT_PER_NIGHT],
  ] as const) {
    let date = (await store.get(cursor)) ?? previousDate(amritsarDate(now));
    for (let i = 0; i < count && date >= ARCHIVE_START; i++) {
      await markPending(store, reason, date, now);
      queued++;
      date = previousDate(date);
    }
    await store.put(cursor, date);
  }
  return queued;
}

const INDEX_CURSOR = "sweep/index-next";
/** Days read from R2 each run: the whole archive in about five hours. */
const INDEX_PER_RUN = 300;
/** Of those, at once: a few MB of day files, not the run's 30. */
const INDEX_AT_ONCE = 50;

/**
 * Rows in the day index for the days stored before there was one: every date once, newest
 * first, from R2 alone. A day written since, or not held yet, gets its row when it's written.
 */
export async function backfillIndex(store: Required<DayStore>, now: Date): Promise<number> {
  let date = (await store.get(INDEX_CURSOR)) ?? amritsarDate(now);
  let indexed = 0;
  for (let read = 0; read < INDEX_PER_RUN && date >= ARCHIVE_START; read += INDEX_AT_ONCE) {
    const dates: string[] = [];
    for (; dates.length < INDEX_AT_ONCE && date >= ARCHIVE_START; date = previousDate(date))
      dates.push(date);
    const held = await Promise.all(dates.map((d) => readDay(store, dayKey(d))));
    const days = held.filter((day) => day !== null);
    // Stored with the wrong text, from before its date was fixed: built again, which indexes it.
    for (const day of days.filter(hasWrongText)) await markPending(store, "text", day.date, now);
    const right = days.filter((day) => !hasWrongText(day));
    await store.index(right);
    await store.put(INDEX_CURSOR, date);
    indexed += right.length;
  }
  return indexed;
}

export function previousDate(date: string): string {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

/**
 * POST /api/days/<date>/prepare: a reader opened a past day whose recordings have no
 * timings. Queues it for aligning (the archive's 10-minute run is the fallback) and, while
 * the budgets allow, starts align.yml straight away, so read-along is ready minutes after
 * the reader presses play rather than after the next archive run. `mayTry` bounds how often
 * one visitor can make us ask BaniDB and SGPC; `startNow` is asked once per file about to
 * be dispatched (the visitor's share of starts, then the site's), so a visit that starts
 * nothing spends no start.
 * `requestAlignments` limits how often each file is tried. No accounts, no body; asking
 * twice is harmless.
 */
export async function handlePrepare(
  request: Request,
  date: string,
  deps: {
    store: Required<DayStore>;
    now: Date;
    fetch?: typeof globalThis.fetch;
    dispatch?: Dispatch;
    mayTry?: () => Promise<boolean>;
    startNow?: () => Promise<boolean>;
  },
): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!isPastDate(date, deps.now))
    return Response.json({ error: "not a past date" }, { status: 404 });
  await markPending(deps.store, "align", date, deps.now);
  let started: string[] = [];
  const { dispatch, startNow } = deps;
  if (dispatch && deps.fetch && startNow && (await (deps.mayTry?.() ?? true))) {
    // Kept here, not from requestAlignments' answer, so a run started before the budget
    // ran out (the recitation, say, then not the Katha) is still reported.
    const dispatched: string[] = [];
    const withinBudget: Dispatch = async (day, kind) => {
      if (!(await startNow())) throw new OverBudget();
      await dispatch(day, kind);
      dispatched.push(kind);
    };
    try {
      const today = (await readDay(deps.store, TODAY_KEY))?.date;
      const result =
        today && date >= today ? null : await refreshDay(date, { ...deps, fetch: deps.fetch });
      if (result && !result.missing) {
        const { day, unanswered } = result;
        await requestAlignments(day, deps.store, withinBudget, deps.now, unanswered);
      }
    } catch (error) {
      // Over budget, or GitHub or BaniDB unreachable: the marker stays for the archive.
      if (!(error instanceof OverBudget))
        console.log(`prepare: ${date} not started now: ${String(error)}`);
    }
    started = dispatched;
  }
  return Response.json({ queued: date, started }, { status: 202 });
}

class OverBudget extends Error {}

/**
 * Fold uploaded timings into a past day as they arrive (the upload endpoint calls this),
 * rather than at the archive's next run. Today's day is the poll's alone, so it's left to
 * the poll. The `pending/merge` marker stays as the fallback.
 */
export async function mergePastDay(
  date: string,
  deps: { store: Required<DayStore>; fetch: typeof globalThis.fetch; now: Date },
): Promise<boolean> {
  const today = (await readDay(deps.store, TODAY_KEY))?.date ?? amritsarDate(deps.now);
  if (date >= today) return false;
  const result = await refreshDay(date, deps);
  return !result.missing && result.wrote;
}
