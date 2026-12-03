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

/** BaniDB's Hukamnama archive starts here; every date from it to today can be opened. */
export const ARCHIVE_START = "2002-01-01";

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
  /** Fetch a date, or "today". Keeps what's held if the network fails. */
  load(ref: string): Promise<void>;
  /**
   * A past day for a list ("On this day"): what's held, in memory or on the phone, as it
   * is, else fetched. A list needs no timings, so a held day isn't asked for again.
   */
  ensure(date: string): Promise<void>;
}

const dayKey = (date: string) => `dh:day:${date}`;
const TODAY_KEY = "dh:today";

export function createDays(deps: {
  fetch: typeof fetch;
  origin: () => string | undefined;
  cache: DayCache;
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

  return createStore<DaysState>()((set, get) => ({
    days: { ...fixtures, ...(todayDay ? { [todayDay.date]: todayDay } : {}) },
    today: todayDay?.date ?? newestFixture,
    status: {},
    async load(ref) {
      const origin = deps.origin();
      // A past day already on the phone; today is always asked again (timings arrive).
      if (ref !== "today" && !get().days[ref]) {
        const held = cachedDay(ref);
        if (held) set((s) => ({ days: { ...s.days, [ref]: held } }));
      }
      if (!origin || get().status[ref] === "loading") return;
      set((s) => ({ status: { ...s.status, [ref]: "loading" } }));
      try {
        const res = await deps.fetch(`${origin}/api/days/${ref}`);
        if (res.status === 404) {
          set((s) => ({ status: { ...s.status, [ref]: "missing" } }));
          return;
        }
        if (!res.ok) throw new Error(`server answered ${res.status}`);
        const day = parseDay(await res.json());
        deps.cache.set(dayKey(day.date), JSON.stringify(day));
        if (ref === "today") deps.cache.set(TODAY_KEY, day.date);
        set((s) => {
          const { [ref]: _, ...status } = s.status;
          return {
            days: { ...s.days, [day.date]: day },
            today: ref === "today" ? day.date : s.today,
            status,
          };
        });
      } catch {
        set((s) => ({ status: { ...s.status, [ref]: "error" } }));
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
