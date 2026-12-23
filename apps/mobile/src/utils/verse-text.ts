/**
 * A verse as the text runs to set, each with its pause mark.
 *
 * Larivaar keeps the words as separate runs and only changes the glue: each
 * word is split into akhar clusters and the words are joined with zero-width
 * spaces, so the text reads joined, still wraps between letters, and the pause
 * colours stay on their words (joining the whole line first, as `larivaar`
 * comes, would lose the word indices the marks are keyed by).
 */
import {
  isVerseMark,
  wordsWithVisraam,
  wrappableLarivaar,
  type Verse,
  type WordPart,
} from "@dh/core";

// By code point: the formatter turns escapes for invisible characters into the
// characters themselves, which no one can then see in the source.
const ZWSP = String.fromCharCode(0x200b);
/** Word joiner: forbids a line break without adding any width. */
const WJ = String.fromCharCode(0x2060);
const NBSP = String.fromCharCode(0xa0);

/** A verse-end mark such as "॥" or "॥੨॥", which must never be split. */
const MARK = /^[॥੦-੯]+$/;

/** iOS breaks "॥੨॥" between ॥ and ੨ unless every gap inside it is joined. */
function unbreakable(mark: string): string {
  // ॥ and the Gurmukhi digits are each one UTF-16 unit, so splitting by unit is exact.
  return mark.split("").join(WJ);
}

export function verseRuns(
  verse: Pick<Verse, "gurmukhi" | "visraam">,
  { larivaar, justified = false }: { larivaar: boolean; justified?: boolean },
): WordPart[] {
  const words = wordsWithVisraam(verse);
  return words.map((word, i) => {
    const next = words[i + 1];
    const body = MARK.test(word.text)
      ? unbreakable(word.text)
      : larivaar
        ? wrappableLarivaar(word.text)
        : word.text;
    if (!next) return { ...word, text: body };
    // An end mark stays with its word: ॥ alone on a row reads as a mistake. On a
    // justified page it may start a row: held to its word there, iOS pushed the
    // pair to the next line and letter-spaced the short line left behind,
    // pulling the akhars of every word on it apart.
    const held = !justified && isVerseMark(next.text);
    const glue = held ? NBSP : larivaar && !MARK.test(next.text) ? ZWSP : " ";
    return { ...word, text: body + glue };
  });
}
