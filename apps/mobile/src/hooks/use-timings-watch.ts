/**
 * Lights the lines of a recording whose read-along arrives while it plays
 * (utils/timings-watch.ts): its day is asked for every 30 s while it plays without one, and
 * the copy that brings timings is handed to the player. Mounted once, in the root layout, so
 * it works on Now Playing and with the day's page closed.
 */
import { useEffect } from "react";

import { playerStore, usePlayer } from "@/audio/player";
import { arrived, untimedDate, WATCH_EVERY_MS } from "@/utils/timings-watch";

import { refreshDay, useHeldDay } from "./use-day";

export function useTimingsWatch(): void {
  const date = usePlayer((s) => untimedDate(s.track));
  const playing = usePlayer((s) => s.playing);
  const day = useHeldDay(date ?? undefined);

  useEffect(() => {
    if (!date || !playing) return;
    const id = setInterval(() => refreshDay(date), WATCH_EVERY_MS);
    return () => clearInterval(id);
  }, [date, playing]);

  useEffect(() => {
    const track = playerStore.getState().track;
    const next = track && day ? arrived(track, day) : null;
    if (next) playerStore.getState().update(next);
  }, [day]);
}
