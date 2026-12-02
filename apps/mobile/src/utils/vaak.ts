/**
 * A Vaak: a shabad opened at random from Sri Guru Granth Sahib Ji, from
 * BaniDB's `/v2/random` (blueprint screen 14).
 *
 * The response is one shabad (`shabadInfo` and `verses`) in the same shape as
 * a Hukamnama's shabads, so it goes through core's own `dayFromBaniDb` and
 * the Vaak tab can use the same Ang view as Today. It has no date of its own;
 * it is given today's, and no audio. A core mapper for a single shabad,
 * returning something smaller than a Day, would be the proper home for this.
 */
import { dayFromBaniDb, type BaniDbHukamnama, type Day } from "@dh/core";

export const RANDOM_URL = "https://api.banidb.com/v2/random";

type Shabad = BaniDbHukamnama["shabads"][number];

/** `isoDate` is today's date in Amritsar (see `amritsarDate`). */
export function vaakDay(random: Shabad, isoDate: string): Day {
  const [year, month, date] = isoDate.split("-").map(Number) as [number, number, number];
  return dayFromBaniDb({
    date: { gregorian: { year, month, date } },
    shabads: [
      {
        shabadInfo: {
          ...random.shabadInfo,
          // BaniDB sends null for some writers (Bhatt bani, Vaars without a named Guru).
          writer: random.shabadInfo.writer ?? { unicode: null, english: "" },
        },
        verses: random.verses,
      },
    ],
  });
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60_000;

/** Today in Amritsar, YYYY-MM-DD: the calendar the Hukamnama keeps. */
export function amritsarDate(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
