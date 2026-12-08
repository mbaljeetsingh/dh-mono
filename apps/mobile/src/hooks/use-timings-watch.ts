/**
 * Lights the lines of a recording whose read-along arrives while it plays
 * (utils/timings-watch.ts). From the first time it plays without one, its day is asked for
 * every 30 s while it plays, for up to 25 minutes (the website's cadence, kept per recording
 * here, since today's Katha comes hours after the recitation), and the copy that brings
 * timings is handed to the player. A past day is also sent to the aligner then, wherever it
 * was played from (a Saved card has no day page to ask); one only loaded, paused (a `?t=`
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

import { askForTimings, reloadDay, useHeldDay } from "./use-day";

/** When each recording's watch gives up, from its first play: pausing doesn't restart it. */
const until = new Map<string, number>();

export function useTimingsWatch(): void {
  const key = usePlayer((s) => watchKey(s.track));
  const date = usePlayer((s) => untimedDate(s.track));
  const playing = usePlayer((s) => s.playing);
  const day = useHeldDay(date ?? undefined);

  // The window opens on the first play, not on loading.
  useEffect(() => {
    if (!key || !date || !playing || until.has(key)) return;
    until.set(key, Date.now() + WATCH_FOR_MS);
    askForTimings(date);
  }, [key, date, playing]);

  // Keyed on the recording alone: a stream that stalls for a moment reports playing=false,
  // and restarting the interval on each would keep it from ever firing.
  useEffect(() => {
    if (!key || !date) return;
    const id = setInterval(() => {
      const end = until.get(key);
      if (end === undefined || !playerStore.getState().playing) return;
      if (Date.now() > end) clearInterval(id);
      else reloadDay(date);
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
