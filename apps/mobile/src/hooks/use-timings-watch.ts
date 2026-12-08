/**
 * Lights the lines of a recording whose read-along arrives while it plays
 * (utils/timings-watch.ts): its day is asked for every 30 s while it plays without one, for
 * up to 25 minutes as on the website, and the copy that brings timings is handed to the
 * player. A past day is also sent to the aligner, wherever it was played from (a Saved card
 * has no day page to ask). Mounted once, in the root layout, so it works on Now Playing and
 * with the day's page closed.
 */
import { useEffect } from "react";

import { playerStore, usePlayer } from "@/audio/player";
import { arrived, untimedDate, WATCH_EVERY_MS, WATCH_FOR_MS } from "@/utils/timings-watch";

import { askForTimings, reloadDay, useHeldDay } from "./use-day";

/** When each date's watch gives up: kept across pauses, so pausing doesn't restart it. */
const until = new Map<string, number>();

export function useTimingsWatch(): void {
  const date = usePlayer((s) => untimedDate(s.track));
  const playing = usePlayer((s) => s.playing);
  const day = useHeldDay(date ?? undefined);

  useEffect(() => {
    if (!date || !playing) return;
    askForTimings(date);
    if (!until.has(date)) until.set(date, Date.now() + WATCH_FOR_MS);
    const id = setInterval(() => {
      if (Date.now() > until.get(date)!) clearInterval(id);
      else reloadDay(date);
    }, WATCH_EVERY_MS);
    return () => clearInterval(id);
  }, [date, playing]);

  useEffect(() => {
    const track = playerStore.getState().track;
    const next = track && day ? arrived(track, day) : null;
    if (next) playerStore.getState().update(next);
  }, [day]);
}
