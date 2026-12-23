/**
 * A verse's words as nested Text spans, so a line, a page or a sheet can set
 * them inside its own Text.
 *
 * Visraam colours: amber for the main pause, green for the secondary, as
 * Gurbani readers expect.
 */
import type { Verse } from "@dh/core";
import { Text } from "react-native";

import { verseRuns } from "@/utils/verse-text";

const VISRAAM_CLASS = {
  main: "text-visraam-main",
  secondary: "text-visraam-secondary",
} as const;

/** global.css's dark visraam colours, for Now Playing: classes follow the app's theme, not that screen. */
const VISRAAM_DARK = { main: "#e09a45", secondary: "#6fbf66" } as const;

export function VerseWords({
  verse,
  visraam,
  larivaar,
  justified,
  dark = false,
}: {
  verse: Pick<Verse, "gurmukhi" | "visraam">;
  visraam: boolean;
  larivaar: boolean;
  /** Set in a justified block (the Page view). */
  justified?: boolean;
  /** On Now Playing, which is dark whatever the theme. */
  dark?: boolean;
}) {
  return verseRuns(verse, { larivaar, justified }).map((run, i) => {
    const mark = visraam ? run.visraam : undefined;
    return mark ? (
      <Text
        key={i}
        className={dark ? undefined : VISRAAM_CLASS[mark]}
        style={dark ? { color: VISRAAM_DARK[mark] } : undefined}
      >
        {run.text}
      </Text>
    ) : (
      run.text
    );
  });
}
