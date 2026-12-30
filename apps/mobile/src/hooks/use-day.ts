/**
 * Which Day a screen shows.
 *
 * Today is the newest day the server has given us (asked again whenever the app comes to
 * the front); any other is opened by date (Calendar, Saved) and fetched on first open. The
 * random shabad is not a dated Hukamnama, so routes refer to it as "random" and it is read from the
 * random shabad store. Each is a checked `Day`, so one Ang view serves all.
 */
import { hasWrongText, SITE, type Day } from "@dh/core";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

import { createDays, type DayStatus } from "@/utils/days";
import { mmkv } from "@/utils/storage";

import { useRandom } from "./use-random";

/** Settings → Developer → Day server; read on every request, so a change applies at once. */
export const DEV_API_ORIGIN_KEY = "dh:dev-api-origin";

/**
 * Where days come from: the developer setting in a dev build, else EXPO_PUBLIC_API_ORIGIN
 * (a staging build), else the website.
 */
export function apiOrigin(): string {
  const dev = __DEV__ ? mmkv.getString(DEV_API_ORIGIN_KEY) : undefined;
  return (dev || process.env.EXPO_PUBLIC_API_ORIGIN || SITE).replace(/\/$/, "");
}

const daysStore = createDays({
  fetch: (...args) => fetch(...args),
  origin: apiOrigin,
  cache: { get: (k) => mmkv.getString(k), set: (k, v) => mmkv.set(k, v) },
  inFront: () => AppState.currentState === "active",
});

/** A route's reference to a day: a date, or "random". */
export type DayRef = string;

export const RANDOM: DayRef = "random";

export function useToday(): Day {
  const day = useStore(daysStore, (s) => s.days[s.today]!);
  useEffect(() => {
    void daysStore.getState().load("today");
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void daysStore.getState().load("today");
    });
    return () => sub.remove();
  }, []);
  return day;
}

/** Today couldn't be fetched, so the day shown as the newest may not be. */
export function useTodayFailed(): boolean {
  return useStore(daysStore, (s) => s.todayFailed);
}

export function useDayRef(ref: DayRef | undefined): Day | null {
  return useDayLookup(ref).day;
}

/** A day and, while it isn't here, why: loading, missing (BaniDB has none) or error. */
export function useDayLookup(ref: DayRef | undefined): { day: Day | null; status?: DayStatus } {
  const random = useRandom((s) => s.day);
  const date = ref === RANDOM ? undefined : ref;
  const day = useStore(daysStore, (s) => (date ? s.days[date] : s.days[s.today]) ?? null);
  const status = useStore(daysStore, (s) => (date ? s.status[date] : undefined));
  useEffect(() => {
    // Not on the phone yet, or held without read-along: ask the server, which has the
    // timings once the aligner has run (askForTimings). A held one skips the HTTP cache: its
    // copy there may be older than the one the read-along watch brought, and would replace it.
    // One held with text BaniDB has since corrected is asked for too, timings or not.
    const held = date ? daysStore.getState().days[date] : undefined;
    if (date && (!held || !timed(held) || hasWrongText(held)))
      void daysStore.getState().load(date, { fresh: !!held });
    // One that couldn't be loaded is asked for again when the app comes back to the front,
    // past the HTTP cache too: it may be held, and only its last refresh have failed.
    const sub = AppState.addEventListener("change", (state) => {
      if (date && state === "active" && daysStore.getState().status[date] === "error")
        void daysStore.getState().load(date, { fresh: true });
    });
    return () => sub.remove();
  }, [date]);
  if (ref === RANDOM) return { day: random };
  return { day, status: day ? undefined : (status ?? "loading") };
}

/**
 * Earlier years' days for "On this day", in the order given: each one held is shown as it
 * is, the rest are fetched two at a time, as the web does, and kept on the phone. A year
 * BaniDB has nothing for drops out; one still loading, or that failed, has no `day`.
 */
export function useOnThisDay(dates: readonly string[]): { date: string; day?: Day }[] {
  const days = useStore(daysStore, (s) => s.days);
  const status = useStore(daysStore, (s) => s.status);
  const key = dates.join();
  useEffect(() => {
    const queue = dates.filter((d) => !daysStore.getState().days[d]);
    let live = true;
    const worker = async () => {
      for (let next = queue.shift(); next && live; next = queue.shift())
        await daysStore.getState().ensure(next);
    };
    void Promise.all([worker(), worker()]);
    return () => {
      live = false;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return dates.filter((d) => status[d] !== "missing").map((d) => ({ date: d, day: days[d] }));
}

/** Both recordings the day has carry their timings. */
function timed(day: Day): boolean {
  return (["recitation", "katha"] as const).every(
    (k) => !day.audio[k] || day.audio[k]!.lines?.length || day.audio[k]!.chapters?.length,
  );
}

const asked = new Set<string>();

/**
 * A past day is playing with no read-along yet (from the day's page or anywhere else): ask
 * the website to make it (it starts the aligner, as the web page does). Called on every
 * play, sent once per day per session (a request that fails is sent on the next play); the timings reach this phone through
 * hooks/use-timings-watch.ts, which asks for the day again while it plays.
 */
export function askForTimings(date: string): void {
  if (asked.has(date) || date >= daysStore.getState().today) return;
  asked.add(date);
  void fetch(`${apiOrigin()}/api/days/${date}/prepare`, { method: "POST" })
    .then((res) => res.ok || asked.delete(date))
    .catch(() => asked.delete(date));
}

/**
 * Ask the server again for the day an alert is about, outside React. A "Katha is ready" alert
 * arrives while Today still holds the day from before the Katha (the app may never have left
 * the front, so the AppState refresh in useToday doesn't fire): without this, tapping it
 * showed Katha "Not available yet". What is playing carries its own copy of the day; only
 * timings it lacked are handed to it (hooks/use-timings-watch.ts).
 */
export function refreshDay(date: unknown): void {
  const state = daysStore.getState();
  const past = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && date < state.today;
  void state.load(past ? date : "today", { fresh: true });
}

/**
 * Ask the server again for one date, skipping the phone's HTTP cache. Unlike `refreshDay`,
 * never moves Today: asking for today's date while it plays mustn't turn Today to a newer
 * day under the reader.
 */
export function reloadDay(date: string): void {
  void daysStore.getState().load(date, { fresh: true });
}

/** The date Today is on, outside React (where an alert's tap is handled). */
export function todayDate(): string {
  return daysStore.getState().today;
}

/** The date Today is on: the Calendar's last day. */
export function useTodayDate(): string {
  return useStore(daysStore, (s) => s.today);
}

/**
 * A day for a list (a Saved card's play and download buttons): the one on the phone, or
 * fetched once if it isn't. Never asked for again just for timings, as opening it would be.
 */
export function useHeldDay(date: string | undefined): Day | null {
  const day = useStore(daysStore, (s) => (date ? (s.days[date] ?? null) : null));
  useEffect(() => {
    if (date) void daysStore.getState().ensure(date);
  }, [date]);
  return day;
}

/** The days loaded since the app started, by date (bold in the Calendar). */
export function useHeldDays(): Readonly<Record<string, Day>> {
  return useStore(daysStore, (s) => s.days);
}

/**
 * The day Today shows while it's in front and swiped away from the newest: the idle player
 * offers that day's recording, so its "play" plays the page on screen. Null otherwise.
 */
export const turnedDayStore = createStore<{ date: string | null }>(() => ({ date: null }));

export function useTurnedDate(): string | null {
  return useStore(turnedDayStore, (s) => s.date);
}

/**
 * Asks Today to come back to the newest day, outside React. A tapped alert navigates to "/",
 * but Today stays mounted under its tab and keeps the day it was swiped to: tapped after a
 * swipe back to 3 Dec, the morning's alert opened 3 Dec, not the day it was about.
 */
export const backToTodayStore = createStore<{ asked: number }>(() => ({ asked: 0 }));

export function backToToday(): void {
  backToTodayStore.setState((s) => ({ asked: s.asked + 1 }));
}
