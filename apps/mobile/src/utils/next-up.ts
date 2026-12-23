/**
 * The Katha the idle player offers, or null for the day's Hukamnama.
 *
 * Today's unfinished Katha comes first. An earlier day's waits until today's Hukamnama has
 * been listened to: the new Hukamnama is what the morning is for.
 */
import { placeIn, shiftDate, type KathaPlace } from "@dh/core";

/** After a week the listener has moved on: its own day still carries it on. */
const OFFER_DAYS = 7;

export function nextUp(
  today: string,
  { places, heard }: { places: readonly KathaPlace[]; heard: string },
): KathaPlace | null {
  const todays = placeIn(places, today);
  if (todays || heard < today) return todays;
  const since = shiftDate(today, -OFFER_DAYS);
  // The last one listened to is first.
  return places.find((p) => p.date >= since && p.date < today) ?? null;
}
