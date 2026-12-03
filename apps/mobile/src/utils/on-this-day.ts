/**
 * "On this day": the same date in every earlier year of the archive, as the web lists it
 * under a day (apps/web/src/days.ts).
 *
 * Plain TypeScript, so it's tested with `vp test`.
 */
import { ARCHIVE_START } from "./days.ts";

/** The same month and day in each earlier year back to the archive's start, newest first. */
export function onThisDayDates(date: string): string[] {
  const year = Number(date.slice(0, 4));
  const first = Number(ARCHIVE_START.slice(0, 4));
  return (
    Array.from({ length: Math.max(0, year - first) }, (_, i) => `${year - 1 - i}${date.slice(4)}`)
      // 29 Feb only exists in leap years; elsewhere Date rolls it over to 1 Mar.
      .filter((d) => new Date(`${d}T00:00:00Z`).toISOString().startsWith(d))
  );
}
