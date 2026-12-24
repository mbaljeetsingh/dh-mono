/**
 * Where a listener stopped in a Katha, so it can be carried on from there: about an hour is
 * more than most people have in one sitting. Kept on the device only.
 *
 * The Katha alone. The Hukamnama is a few minutes and is read from the top each time.
 */
import { z } from "zod";

const KathaPlace = z.object({
  /** The day the Katha belongs to. */
  date: z.iso.date(),
  /** Seconds into the file. */
  at: z.number().positive(),
  /** The file's length, so the time left can be said before it is loaded again. */
  duration: z.number().positive(),
  /**
   * The file's Last-Modified. SGPC now and then uploads a day's file again, and a place in
   * one file means nothing in the next.
   */
  lastModified: z.string(),
});
export type KathaPlace = z.infer<typeof KathaPlace>;

/** Kirtan Player's rule: nothing to come back to this close to either end. */
const EDGE_SEC = 30;
/** Enough for anyone's unfinished Kathas; the oldest goes first. */
const KEPT = 10;

/** How long a Katha that carried on says so, and offers to start over. */
const CARRIED_ON_SEC = 15;

/**
 * Whether a Katha at `position` is still by the place it carried on from: not once it has
 * played on, or has been moved or played again from the top, by the lock screen too.
 */
export function justCarriedOn(from: number | null, position: number): from is number {
  return from !== null && Math.abs(position - from) < CARRIED_ON_SEC;
}

/**
 * The places once the listener has got to `place`, newest first. Under `EDGE_SEC` in, the
 * places stay as they were: a Katha tapped by mistake keeps the place it had. In its last
 * `EDGE_SEC` it is finished, and its place goes.
 */
export function keepPlace(places: readonly KathaPlace[], place: KathaPlace): KathaPlace[] {
  if (place.at < EDGE_SEC) return [...places];
  const others = dropPlace(places, place.date);
  return place.duration - place.at <= EDGE_SEC ? others : [place, ...others].slice(0, KEPT);
}

/** The places without a day's: its listener started it over, or SGPC has a new file. */
export function dropPlace(places: readonly KathaPlace[], date: string): KathaPlace[] {
  return places.filter((p) => p.date !== date);
}

/**
 * The place in a day's Katha. `lastModified` is the file's now; without it (SGPC can't be
 * reached) the place stands, to be checked once the file answers.
 */
export function placeIn(
  places: readonly KathaPlace[],
  date: string,
  lastModified?: string | null,
): KathaPlace | null {
  const place = places.find((p) => p.date === date);
  if (!place) return null;
  return lastModified && !sameFile(place, lastModified) ? null : place;
}

/** Whether a place is in the file with this Last-Modified (an HTTP date or ISO, as they come). */
export function sameFile(place: KathaPlace, lastModified: string): boolean {
  return Date.parse(place.lastModified) === Date.parse(lastModified);
}

/** "34 min left". */
export function timeLeft({ at, duration }: Pick<KathaPlace, "at" | "duration">): string {
  return `${Math.max(1, Math.round((duration - at) / 60))} min left`;
}

/** Places as stored on the device; anything unreadable is no places. */
export function parsePlaces(raw: string | null | undefined): KathaPlace[] {
  try {
    return z.array(KathaPlace).parse(JSON.parse(raw ?? "[]"));
  } catch {
    return [];
  }
}
