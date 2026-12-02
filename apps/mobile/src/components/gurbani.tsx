/**
 * A verse's words as nested Text spans, so a line, a page or a sheet can set
 * them inside its own Text.
 *
 * Visraam colours follow SikhiToTheMax and iGurbani: amber for the main pause,
 * green for the secondary.
 */
import type { Verse } from "@dh/core";
import { Text } from "react-native";

import { verseRuns } from "@/utils/verse-text";

const VISRAAM_CLASS = {
  main: "text-highlight",
  secondary: "text-success",
} as const;

export function VerseWords({
  verse,
  visraam,
  larivaar,
}: {
  verse: Pick<Verse, "gurmukhi" | "visraam">;
  visraam: boolean;
  larivaar: boolean;
}) {
  return verseRuns(verse, { larivaar }).map((run, i) => {
    const mark = visraam && run.visraam ? VISRAAM_CLASS[run.visraam] : undefined;
    return mark ? (
      <Text key={i} className={mark}>
        {run.text}
      </Text>
    ) : (
      run.text
    );
  });
}
