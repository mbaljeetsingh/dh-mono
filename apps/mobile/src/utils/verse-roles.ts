/**
 * What a verse is doing in the shabad, read from its text: the heading
 * ("ਸੋਰਠਿ ਮਹਲਾ ੫ ॥") and the Rahao pair, which is set heavier, as in print.
 */
import type { Verse } from "@dh/core";

const RAHAO = "ਰਹਾਉ";
/** A verse that closes a numbered stanza: "…ਨਾਸੇ ॥੧॥". */
const STANZA_END = /॥[੦-੯]+॥\s*$/;

/**
 * The opening heading line, if the shabad has one: the first verse, naming a
 * Mahala ("ਮਹਲਾ ੫", "ਮਃ ੩") and closing on a single ॥ rather than a stanza number.
 */
export function isHeading(verses: readonly Pick<Verse, "gurmukhi">[], index: number): boolean {
  if (index !== 0 || verses.length < 2) return false;
  const text = verses[0]!.gurmukhi;
  return /(ਮਹਲਾ|ਮਃ)/.test(text) && !STANZA_END.test(text) && !text.includes(RAHAO);
}

/**
 * The verses of the Rahao: the one marked ਰਹਾਉ and those before it back to
 * the end of the previous stanza (it is usually a pair of lines, and only the
 * second carries the word).
 */
export function rahaoVerses(verses: readonly Pick<Verse, "gurmukhi">[]): Set<number> {
  const out = new Set<number>();
  verses.forEach((verse, i) => {
    if (!verse.gurmukhi.includes(RAHAO)) return;
    out.add(i);
    for (let j = i - 1; j >= 0; j--) {
      const prev = verses[j]!.gurmukhi;
      if (STANZA_END.test(prev) || prev.includes(RAHAO) || isHeading(verses, j)) break;
      out.add(j);
    }
  });
  return out;
}

/**
 * The line to lead with when the shabad is shown in one line (a share, a
 * saved card, the lock screen before anything is lit): the first line of the
 * Rahao, its central thought, else the first line after the heading.
 */
export function featuredVerse(verses: readonly Pick<Verse, "gurmukhi">[]): number {
  const rahao = [...rahaoVerses(verses)].sort((a, b) => a - b)[0];
  if (rahao !== undefined) return rahao;
  return isHeading(verses, 0) ? 1 : 0;
}
