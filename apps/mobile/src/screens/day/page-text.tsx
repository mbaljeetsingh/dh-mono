/**
 * The Page view: the shabad as one justified block, close to how it sits on
 * the Ang. Words stay separated (padchhed) unless Larivaar is on. Each verse
 * is still its own span, so tapping one opens its line sheet, and the one
 * being read carries the read-along wash as its background.
 */
import type { Verse } from "@dh/core";
import { useRouter } from "expo-router";
import { Text } from "react-native";

import { VerseWords } from "@/components/gurbani";
import type { DayRef } from "@/hooks/use-day";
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
    >
      {verses.slice(from).map((verse, i) => {
        const index = from + i;
        return (
          <Text
            key={verse.id}
            // Inline spans can't hold the fading layer the Lines view uses, so
            // the lit span takes the wash's first colour directly.
            style={index === lit ? { backgroundColor: colors.verseActiveFrom } : undefined}
            onPress={() =>
              router.push({
                pathname: "/line/[verse]",
                params: { verse: String(index), day: dayRef },
              })
            }
          >
            <VerseWords verse={verse} visraam={settings.visraam} larivaar={settings.larivaar} />
            {index < verses.length - 1 ? " " : ""}
          </Text>
        );
      })}
    </Text>
  );
}
