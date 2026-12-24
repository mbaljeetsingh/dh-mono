import type { Verse } from "@dh/core";

/** A verse that closes a numbered stanza: "…ਨਾਸੇ ॥੧॥". */
const STANZA_END = /॥[੦-੯]+॥\s*$/;

/**
 * The opening heading line, if the shabad has one: the first verse, naming a
 * Mahala ("ਮਹਲਾ ੫", "ਮਃ ੩") and closing on a single ॥ rather than a stanza number.
 */
export function isHeading(verses: readonly Pick<Verse, "gurmukhi">[], index: number): boolean {
  if (index !== 0 || verses.length < 2) return false;
  const text = verses[0]!.gurmukhi;
  return /(ਮਹਲਾ|ਮਃ)/.test(text) && !STANZA_END.test(text) && !text.includes("ਰਹਾਉ");
}
