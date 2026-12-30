/**
 * The days this phone can open, and the way to get one.
 *
 * Days come from the website's `/api/days/<date>` (and `/api/days/today`), which reads them
 * from R2 and builds a past day nobody has opened yet. Each one fetched is kept on the phone
 * (`cache`), so a day read once opens offline and instantly. Without an origin (no
 * `EXPO_PUBLIC_API_ORIGIN`, no developer setting) the recorded fixtures are all there is.
 *
 * 2 Dec is assembled from the aligner's probe for that morning (the shabad, and the
 * recitation and Katha timings, read from tools/aligner/fixtures rather than copied).
 *
 * Plain TypeScript (no React Native imports) so it's tested with `vp test`; the MMKV cache
 * and the origin are handed in by hooks/use-day.ts.
 */
import { parseDay, type Day } from "@dh/core";
import dec01 from "@dh/core/fixtures/day-2026-12-01.json" with { type: "json" };
import { createStore } from "zustand/vanilla";

import dec02Shabad from "../../../../tools/aligner/fixtures/day-2026-12-02.json" with { type: "json" };
import dec02Katha from "../../../../tools/aligner/fixtures/katha-2026-12-02.json" with { type: "json" };
import dec02Recitation from "../../../../tools/aligner/fixtures/recitation-2026-12-02.json" with { type: "json" };

export const FIXTURE_DAYS: readonly Day[] = [
  parseDay(dec01),
  parseDay({ ...dec02Shabad, audio: { recitation: dec02Recitation, katha: dec02Katha } }),
];

export interface DayCache {
  get(key: string): string | undefined;
  set(key: string, value: string): void;
}

export type DayStatus = "loading" | "missing" | "error";

export interface DaysState {
  days: Record<string, Day>;
  /** The date Today shows: the newest day the server has given us. */
  today: string;
  status: Record<string, DayStatus>;
  /** The last answer to "today" was a failure: what Today shows may not be the newest. */
  todayFailed: boolean;
  /**
   * Fetch a date, or "today". Keeps what's held if the network fails, and asks for "today"
   * again by itself until it comes (RETRY_MS). `fresh` (an alert
   * said the day changed on the server) skips the phone's HTTP cache, and if a fetch of the
   * day is already on its way, asks once more after it: that one may have left before the
   * change.
   */
  load(ref: string, options?: { fresh?: boolean }): Promise<void>;
  /**
   * A past day for a list ("On this day"): what's held, in memory or on the phone, as it
   * is, else fetched. A list needs no timings, so a held day isn't asked for again.
   */
  ensure(date: string): Promise<void>;
}

const dayKey = (date: string) => `dh:day:${date}`;
const TODAY_KEY = "dh:today";
/** A stalled request would leave the day "loading", and every later load of it would wait on it. */
const WAIT_MS = 15_000;
/**
 * How long after each failure in a row "today" is asked for again; the last repeats. It was
 * asked for once each time the app came to the front, so one dropped connection as it opened
 * left yesterday's Hukamnama and Katha there for as long as it stayed open.
 */
const RETRY_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

export function createDays(deps: {
  fetch: typeof fetch;
  origin: () => string | undefined;
  cache: DayCache;
  /**
   * Whether the app is in front. Playing audio keeps it running behind, where there's no one
   * to retry for; coming back to the front asks for today anyway (hooks/use-day.ts).
   */
  inFront: () => boolean;
}) {
  const fixtures = Object.fromEntries(FIXTURE_DAYS.map((d) => [d.date, d]));
  const cachedDay = (date: string): Day | undefined => {
    const raw = deps.cache.get(dayKey(date));
    if (!raw) return undefined;
    try {
      return parseDay(JSON.parse(raw));
    } catch {
      return undefined;
    }
  };
  const cachedToday = deps.cache.get(TODAY_KEY);
  // sort(), not toSorted(): Hermes in SDK 58 has no toSorted, and the app crashed at launch.
  // map() already made a fresh array, so sorting it in place touches nothing shared.
  const newestFixture = FIXTURE_DAYS.map((d) => d.date)
    .sort()
    .at(-1)!;
  const todayDay = cachedToday ? cachedDay(cachedToday) : undefined;
  const askAgain = new Set<string>();
  let retry: ReturnType<typeof setTimeout> | undefined;
  /** Failures of "today" in a row. */
  let failures = 0;

  return createStore<DaysState>()((set, get) => ({
    days: { ...fixtures, ...(todayDay ? { [todayDay.date]: todayDay } : {}) },
    today: todayDay?.date ?? newestFixture,
    status: {},
    todayFailed: false,
    async load(ref, options) {
      const origin = deps.origin();
      // A past day already on the phone; today is always asked again (timings arrive).
      if (ref !== "today" && !get().days[ref]) {
        const held = cachedDay(ref);
        if (held) set((s) => ({ days: { ...s.days, [ref]: held } }));
      }
      if (!origin) return;
      if (get().status[ref] === "loading") {
        if (options?.fresh) askAgain.add(ref);
        return;
      }
      set((s) => ({ status: { ...s.status, [ref]: "loading" } }));
      if (ref === "today") clearTimeout(retry);
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), WAIT_MS);
      try {
        const url = `${origin}/api/days/${ref}`;
        // /api/days/today is sent with max-age=60, so the phone may answer from its own cache.
        const res = await deps.fetch(
          url,
          options?.fresh ? { cache: "no-store", signal: abort.signal } : { signal: abort.signal },
        );
        // There is always a newest day, so none for "today" is a failure like any other.
        if (res.status === 404 && ref !== "today") {
          set((s) => ({ status: { ...s.status, [ref]: "missing" } }));
          return;
        }
        if (!res.ok) throw new Error(`server answered ${res.status}`);
        const fetched = parseDay(await res.json());
        const json = JSON.stringify(fetched);
        // Asked again every 30 s while a recording waits for read-along: an unchanged day
        // keeps its object (no re-render of every screen showing it) and isn't written again.
        const held = get().days[fetched.date];
        const same = !!held && JSON.stringify(held) === json;
        const day = same ? held : fetched;
        if (!same) deps.cache.set(dayKey(day.date), json);
        if (ref === "today") {
          deps.cache.set(TODAY_KEY, day.date);
          failures = 0;
        }
        set((s) => {
          const { [ref]: _, ...status } = s.status;
          return {
            days: same ? s.days : { ...s.days, [day.date]: day },
            today: ref === "today" ? day.date : s.today,
            todayFailed: ref === "today" ? false : s.todayFailed,
            status,
          };
        });
      } catch {
        set((s) => ({
          status: { ...s.status, [ref]: "error" },
          todayFailed: ref === "today" || s.todayFailed,
        }));
        if (ref === "today") {
          const wait = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)];
          retry = setTimeout(() => {
            if (deps.inFront()) void get().load("today", { fresh: true });
          }, wait);
        }
      } finally {
        clearTimeout(timer);
        if (askAgain.delete(ref)) await get().load(ref, { fresh: true });
      }
    },
    async ensure(date) {
      if (get().days[date]) return;
      const held = cachedDay(date);
      if (held) {
        set((s) => ({ days: { ...s.days, [date]: held } }));
        return;
      }
      await get().load(date);
    },
  }));
}
