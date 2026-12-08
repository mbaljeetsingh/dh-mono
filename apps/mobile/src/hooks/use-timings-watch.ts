/**
 * Lights the lines of a recording whose read-along arrives while it plays
 * (utils/timings-watch.ts). From the first time it plays without one, its day is asked for
 * every 30 s while it plays, for up to 25 minutes (the website's cadence, kept per recording
 * here, since today's Katha comes hours after the recitation), and the copy that brings
 * timings is handed to the player. A past day is also sent to the aligner on a play, wherever
 * it was played from (a Saved card has no day page to ask); one only loaded, paused (a `?t=`
 * link), asks for nothing. Mounted once, in the root layout, so it works on Now Playing and
 * with the day's page closed.
 */
import { useEffect } from "react";

import { playerStore, usePlayer } from "@/audio/player";
import {
  arrived,
  untimedDate,
  WATCH_EVERY_MS,
  WATCH_FOR_MS,
  watchKey,
} from "@/utils/timings-watch";

import { askForTimings, reloadDay, useHeldDay, useTodayDate } from "./use-day";

/** When each recording's watch gives up, from the play that opened it: pausing doesn't restart it. */
const until = new Map<string, number>();

export function useTimingsWatch(): void {
  const key = usePlayer((s) => watchKey(s.track));
  const date = usePlayer((s) => untimedDate(s.track));
  const playing = usePlayer((s) => s.playing);
  const today = useTodayDate();
  const day = useHeldDay(date ?? undefined);

  // Opens on a play, not on loading. Asks on every play, and again once Today is known
  // (askForTimings sends each date once, and can't tell a past day before Today loads). A
  // window that ran out opens again on a play as long again after it (the aligner retries an
  // hour later); not at once, since a stream recovering from a stall reports a play too.
  useEffect(() => {
    if (!key || !date || !playing) return;
    askForTimings(date);
    const end = until.get(key);
    if (end === undefined || Date.now() > end + WATCH_FOR_MS) {
      until.set(key, Date.now() + WATCH_FOR_MS);
    }
  }, [key, date, playing, today]);

  // Keyed on the recording alone: a stream that stalls for a moment reports playing=false,
  // and restarting the interval on each would keep it from ever firing. Coming back to a
  // recording finds its window where it was.
  useEffect(() => {
    if (!key || !date) return;
    const id = setInterval(() => {
      const end = until.get(key);
      if (end !== undefined && Date.now() <= end && playerStore.getState().playing) reloadDay(date);
    }, WATCH_EVERY_MS);
    return () => clearInterval(id);
  }, [key, date]);

  // Also on a newly loaded recording: the phone may already hold its day with timings.
  useEffect(() => {
    const track = playerStore.getState().track;
    const next = track && day ? arrived(track, day) : null;
    if (next) playerStore.getState().update(next);
  }, [day, key]);
}
