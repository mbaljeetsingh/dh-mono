/** Which verses of a shabad are its heading and its Rahao. */
import type { Verse } from "./day.ts";

/** Ends with a verse number such as ॥੧॥ or ॥੪॥੭॥੫੭॥: the close of a pada. */
const PADA_END = /॥[੦-੯]+॥\s*$/;

/** What opens a shabad and isn't its text: the Raag and Mahalla (ਧਨਾਸਰੀ ਛੰਤ ਮਹਲਾ ੪ ਘਰੁ ੧), and ੴ. */
const OPENING = /ਮਹਲਾ|ਮਃ|ੴ/;

/**
 * Indexes of the Rahao verses: the verse marked ਰਹਾਉ and the lines of its pada before it
 * (back to the previous numbered close, or the opening), all set heavier, as in the Saroop.
 */
export function rahaoVerses(verses: readonly Pick<Verse, "gurmukhi">[]): Set<number> {
  const out = new Set<number>();
  verses.forEach((v, i) => {
    if (!v.gurmukhi.includes("ਰਹਾਉ")) return;
    out.add(i);
    for (let j = i - 1; j >= 0; j--) {
      const prev = verses[j]!.gurmukhi;
      if (PADA_END.test(prev) || OPENING.test(prev)) break;
      out.add(j);
    }
  });
  return out;
}

/** The opening line that names the Raag and Mahalla, e.g. ਸੋਰਠਿ ਮਹਲਾ ੫ ॥ */
export function isHeading(gurmukhi: string): boolean {
  return /ਮਹਲਾ|ਮਃ/.test(gurmukhi) && !PADA_END.test(gurmukhi) && gurmukhi.split(" ").length <= 5;
}

/**
 * The line to show a shabad by when there's room for one: the first of the Rahao, its
 * central thought, else the first after the headings.
 */
export function leadVerse(verses: readonly Pick<Verse, "gurmukhi">[]): number {
  const rahao = Math.min(...rahaoVerses(verses));
  if (Number.isFinite(rahao)) return rahao;
  const first = verses.findIndex(
    ({ gurmukhi: line }) => PADA_END.test(line) || !(OPENING.test(line) || line.includes("ਸਲੋਕ")),
  );
  return first < 0 ? verses.length - 1 : first;
}

/**
 * The Rahao, or the first pada of a Salok or Pauri, which has none: the part to show when
 * there's no room for the whole shabad. Whole, because one line's translation often stops
 * mid-sentence.
 */
export function featuredVerses(verses: readonly Verse[]): Verse[] {
  const rahao = Math.min(...rahaoVerses(verses));
  const start = Number.isFinite(rahao) ? rahao : verses.findIndex((v) => !isHeading(v.gurmukhi));
  const end = verses.findIndex(
    (v, i) => i >= start && (v.gurmukhi.includes("ਰਹਾਉ") || PADA_END.test(v.gurmukhi)),
  );
  return verses.slice(start, end < 0 ? undefined : end + 1);
}
