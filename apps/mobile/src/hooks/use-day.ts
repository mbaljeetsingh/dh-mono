/**
 * Which Day a screen shows.
 *
 * Today is the newest day held; any other is opened by date (Calendar, Saved).
 * The Vaak is not a dated Hukamnama, so routes refer to it as "vaak" and it is
 * read from the Vaak store. Each is a checked `Day`, so one Ang view serves all.
 */
import type { Day } from "@dh/core";

import { loadDay, newestDay } from "@/utils/days";

import { useVaak } from "./use-vaak";

/** A route's reference to a day: a date, or "vaak". */
export type DayRef = string;

export const VAAK: DayRef = "vaak";

export function useToday(): Day {
  return newestDay();
}

export function useDayRef(ref: DayRef | undefined): Day | null {
  const vaak = useVaak((s) => s.day);
  if (ref === VAAK) return vaak;
  return ref ? loadDay(ref) : newestDay();
}
