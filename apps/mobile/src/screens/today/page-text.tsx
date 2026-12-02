/**
 * The Page view: the shabad as one justified block, close to how it sits on
 * the Ang. Words stay separated (padchhed) unless Larivaar is on. Each verse
 * is still its own span, so tapping one opens its line sheet.
 */
import type { Verse } from "@dh/core";
import { useRouter } from "expo-router";
import { Text } from "react-native";

import { VerseWords } from "@/components/gurbani";
import type { ReadingSettings } from "@/utils/reading-settings";

export function PageText({
  verses,
  from,
  settings,
}: {
  verses: readonly Verse[];
  /** Index of the first verse in the block (the heading is set apart above it). */
  from: number;
  settings: ReadingSettings;
}) {
  const router = useRouter();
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
            onPress={() =>
              router.push({ pathname: "/line/[verse]", params: { verse: String(index) } })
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
