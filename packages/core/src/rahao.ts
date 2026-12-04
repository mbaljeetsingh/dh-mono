/** Which verses of a shabad are its heading and its Rahao. */
import type { Verse } from "./day.ts";

/** Ends with a verse number such as ॥੧॥ or ॥੪॥੭॥੫੭॥: the close of a pada. */
export const PADA_END = /॥[੦-੯]+॥\s*$/;

/**
 * Indexes of the Rahao verses: the verse marked ਰਹਾਉ and the lines of its pada before it
 * (back to the previous numbered close), all set heavier, as in the Saroop.
 */
export function rahaoVerses(verses: readonly Pick<Verse, "gurmukhi">[]): Set<number> {
  const out = new Set<number>();
  verses.forEach((v, i) => {
    if (!v.gurmukhi.includes("ਰਹਾਉ")) return;
    out.add(i);
    for (let j = i - 1; j >= 0; j--) {
      const prev = verses[j]!.gurmukhi;
      if (PADA_END.test(prev) || isHeading(prev)) break;
      out.add(j);
    }
  });
  return out;
}

/** The opening line that names the Raag and Mahalla, e.g. ਸੋਰਠਿ ਮਹਲਾ ੫ ॥ */
export function isHeading(gurmukhi: string): boolean {
  return /ਮਹਲਾ|ਮਃ/.test(gurmukhi) && !PADA_END.test(gurmukhi) && gurmukhi.split(" ").length <= 5;
}
