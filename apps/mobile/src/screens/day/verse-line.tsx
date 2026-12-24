/**
 * One verse in the Lines view: the Gurbani, then whatever the settings ask for
 * beneath it. Lit while it is being read.
 */
import type { Verse } from "@dh/core";
import { useRouter } from "expo-router";
import type { ComponentRef, Ref } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { VerseWords } from "@/components/gurbani";
import { LitWash, PointedRing } from "@/components/lit-wash";
import type { DayRef } from "@/hooks/use-day";
import { justSwiped } from "@/hooks/use-day-swipe";
import { useColors } from "@/hooks/use-theme";
import type { ReadingSettings } from "@/utils/reading-settings";

export function VerseLine({
  ref,
  dayRef,
  verse,
  index,
  settings,
  rahao,
  heading,
  lit,
  pointedAt,
}: {
  ref?: Ref<ComponentRef<typeof View>>;
  dayRef: DayRef;
  verse: Verse;
  index: number;
  settings: ReadingSettings;
  rahao: boolean;
  heading: boolean;
  lit: boolean;
  /** When a link (`?line=`) pointed at this line, so it is marked once more for each link. */
  pointedAt?: number;
}) {
  const colors = useColors();
  const size = heading ? Math.round(settings.textSize * 0.8) : settings.textSize;
  const router = useRouter();
  const small = Math.max(13, Math.round(settings.textSize * 0.62));
  const { en, pa } = verse.translations;
  const tr = verse.transliterations;

  return (
    <View ref={ref}>
      <LitWash lit={lit} colors={colors} />
      <PointedRing at={pointedAt} colors={colors} />
      <Pressable
        // On iOS each text is an element of its own: a language belongs to a whole element,
        // and in one with the Gurbani, the English would be read in the Punjabi voice.
        accessible={Platform.OS !== "ios"}
        accessibilityRole="link"
        accessibilityState={{ selected: lit }}
        // Not a lift at the end of a swipe to another day.
        onPress={() => {
          if (justSwiped()) return;
          router.push({
            pathname: "/line/[verse]",
            params: { verse: String(index), day: dayRef },
          });
        }}
        className="items-center gap-0.5 rounded-sm px-1 py-1 active:bg-muted"
      >
        <Text
          className={`${rahao ? "font-gurmukhi-heavy" : "font-gurmukhi-bold"} text-center text-verse`}
          style={{ fontSize: size, lineHeight: Math.round(size * 1.5) }}
          accessibilityLanguage="pa"
          // Not `selected` too: iOS keeps a text's traits until its words change, so every line
          // read so far would go on saying it.
          accessibilityRole="link"
        >
          <VerseWords verse={verse} visraam={settings.visraam} larivaar={settings.larivaar} />
        </Text>
        {!heading && settings.englishTransliteration && tr.en ? (
          <SubLine className="italic text-muted-foreground" size={small}>
            {tr.en}
          </SubLine>
        ) : null}
        {!heading && settings.hindiTransliteration && tr.hi ? (
          <SubLine className="text-muted-foreground" size={small} language="hi">
            {tr.hi}
          </SubLine>
        ) : null}
        {!heading && settings.englishTranslation && en ? (
          <SubLine className="text-muted-foreground" size={small}>
            {en.text}
          </SubLine>
        ) : null}
        {!heading && settings.punjabiTranslation && pa ? (
          <SubLine className="font-gurmukhi text-muted-foreground" size={small} language="pa">
            {pa.text}
          </SubLine>
        ) : null}
      </Pressable>
    </View>
  );
}

function SubLine({
  className,
  size,
  language,
  children,
}: {
  className: string;
  size: number;
  language?: string;
  children: string;
}) {
  return (
    <View className="max-w-full">
      <Text
        className={`text-center ${className}`}
        style={{ fontSize: size, lineHeight: Math.round(size * 1.4) }}
        accessibilityLanguage={language}
      >
        {children}
      </Text>
    </View>
  );
}
