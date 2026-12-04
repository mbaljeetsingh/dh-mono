/**
 * "Shabad": the whole shabad with the lit line, kept in view, in Now
 * Playing's dark. Tapping a line plays from where it is first read.
 */
import { firstStartOf, type Day } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { useEffect, useRef, type ComponentRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { player, usePlayer } from "@/audio/player";
import { LitWash } from "@/components/lit-wash";

const c = palettes.dark;

export function ShabadStage({ day }: { day: Day }) {
  const verse = usePlayer((s) => s.verse);
  const lines = usePlayer((s) => s.track?.audio.lines) ?? [];
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const ys = useRef(new Map<number, number>());

  useEffect(() => {
    if (verse === null) return;
    const y = ys.current.get(verse);
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 120), animated: true });
  }, [verse]);

  return (
    <ScrollView ref={scroll} contentContainerClassName="gap-2 px-5 py-6">
      {day.verses.map((v, i) => (
        <View key={v.id} onLayout={(e) => ys.current.set(i, e.nativeEvent.layout.y)}>
          <LitWash lit={verse === i} colors={c} />
          <Pressable
            onPress={() => {
              const t = firstStartOf(lines, i);
              if (t !== null) player.seek(t);
            }}
            className="py-1.5 pl-3.5 pr-3"
          >
            <Text
              style={{ color: c.verse, fontSize: 21, lineHeight: 32 }}
              className="font-gurmukhi-bold"
            >
              {v.gurmukhi}
            </Text>
            {v.translations.en ? (
              <Text
                style={{ color: verse === i ? c.mutedForeground : c.verseTranslation }}
                className="pt-0.5 text-[13px] leading-[18px]"
              >
                {v.translations.en.text}
              </Text>
            ) : null}
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}
