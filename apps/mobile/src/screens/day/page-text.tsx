/**
 * The Page view: the shabad as one justified block, close to how it sits on
 * the Ang. Words stay separated (padchhed) unless Larivaar is on. Each verse
 * is still its own span, so tapping one opens its line sheet. While a verse
 * is read, it carries the read-along wash and the rest step back, as on the
 * web: a wash alone was hard to spot in a justified block.
 */
import type { Verse } from "@dh/core";
import { useRouter } from "expo-router";
import { Text } from "react-native";

import { VerseWords } from "@/components/gurbani";
import type { DayRef } from "@/hooks/use-day";
import { justSwiped } from "@/hooks/use-day-swipe";
import { useColors } from "@/hooks/use-theme";
import type { ReadingSettings } from "@/utils/reading-settings";

export function PageText({
  dayRef,
  verses,
  from,
  settings,
  lit,
}: {
  dayRef: DayRef;
  verses: readonly Verse[];
  /** Index of the first verse in the block (the heading is set apart above it). */
  from: number;
  settings: ReadingSettings;
  lit: number | null;
}) {
  const router = useRouter();
  const colors = useColors();
  const size = settings.textSize;
  return (
    <Text
      className="font-gurmukhi-bold text-verse"
      style={{ fontSize: size, lineHeight: Math.round(size * 1.7), textAlign: "justify" }}
      accessibilityLanguage="pa"
    >
      {verses.slice(from).map((verse, i) => {
        const index = from + i;
        // Nested Text has no opacity, so a verse steps back by a faded ink, and
        // its visraam colours (which would stay at full strength) are dropped.
        const dim = lit !== null && index !== lit;
        return (
          <Text
            key={verse.id}
            // Inline spans can't hold the fading layer the Lines view uses, so
            // the lit span takes the wash's first colour directly.
            style={
              index === lit
                ? { backgroundColor: colors.verseActiveFrom }
                : dim
                  ? { color: `${colors.verse}66` }
                  : undefined
            }
            onPress={() => {
              // Not a lift at the end of a swipe to another day.
              if (justSwiped()) return;
              router.push({
                pathname: "/line/[verse]",
                params: { verse: String(index), day: dayRef },
              });
            }}
          >
            <VerseWords
              verse={verse}
              visraam={settings.visraam && !dim}
              larivaar={settings.larivaar}
              justified
            />
            {index < verses.length - 1 ? " " : ""}
          </Text>
        );
      })}
    </Text>
  );
}
