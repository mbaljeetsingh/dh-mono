/** Small Gurmukhi helpers shared by every surface. */
import type { Verse } from "./day.ts";

const DIGITS = "੦੧੨੩੪੫੬੭੮੯";

/** 623 → "੬੨੩". */
export function toGurmukhiDigits(n: number | string): string {
  return String(n).replace(/[0-9]/g, (d) => DIGITS[Number(d)]!);
}

export type WordPart = { text: string; visraam?: "main" | "secondary" };

/** A verse split into words, each carrying its pause mark, ready to colour. */
export function wordsWithVisraam(verse: Pick<Verse, "gurmukhi" | "visraam">): WordPart[] {
  const marks = new Map(verse.visraam.map((v) => [v.word, v.kind]));
  return verse.gurmukhi.split(" ").map((text, i) => {
    const kind = marks.get(i);
    return kind ? { text, visraam: kind } : { text };
  });
}

/**
 * A verse's closing mark, "॥" or "॥੧॥". A row may break at the space before it, which left it
 * alone on a row of its own, so it is joined to its word with a no-break space.
 */
export function isVerseMark(word: string): boolean {
  return /^॥[॥੦-੯]*$/.test(word);
}

const MATRAS = "ਾਿੀੁੂੇੈੋੌੰਂੱਁਃ਼ੑੵ";
const VIRAMA = "੍";

/**
 * Split Larivaar text into akhar clusters so it can wrap anywhere a reader
 * would, without breaking a letter from its matras. Joined with a zero-width
 * space, Larivaar justifies and wraps like the printed Saroop.
 */
export function larivaarClusters(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const c of text) {
    // A new cluster starts at any base character, unless the previous one was
    // a virama joining it as a half letter (ਪ੍ਰ stays together).
    const startsCluster = !MATRAS.includes(c) && c !== VIRAMA && !cur.endsWith(VIRAMA);
    if (cur && startsCluster) {
      out.push(cur);
      cur = "";
    }
    cur += c;
  }
  if (cur) out.push(cur);
  return out;
}

/** Larivaar text with zero-width spaces between clusters, for wrapping. */
export function wrappableLarivaar(text: string): string {
  return larivaarClusters(text).join("​");
}
