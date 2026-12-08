/**
 * Lights the lines of a recording whose read-along arrives while it plays
 * (utils/timings-watch.ts): its day is asked for every 30 s while it plays without one, for
 * up to 25 minutes per recording as on the website, and the copy that brings timings is
 * handed to the player. A past day is also sent to the aligner, wherever it was played from
 * (a Saved card has no day page to ask). Mounted once, in the root layout, so it works on
 * Now Playing and with the day's page closed.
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

/** When each recording's watch gives up: kept across pauses, so pausing doesn't restart it. */
const until = new Map<string, number>();

export function useTimingsWatch(): void {
  const key = usePlayer((s) => watchKey(s.track));
  const date = usePlayer((s) => untimedDate(s.track));
  const day = useHeldDay(date ?? undefined);

  // Keyed on the recording alone: a stream that stalls for a moment reports playing=false,
  // and restarting the interval on each would keep it from ever firing.
  useEffect(() => {
    if (!key || !date) return;
    askForTimings(date);
    if (!until.has(key)) until.set(key, Date.now() + WATCH_FOR_MS);
    const id = setInterval(() => {
      if (Date.now() > until.get(key)!) clearInterval(id);
      else if (playerStore.getState().playing) reloadDay(date);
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
