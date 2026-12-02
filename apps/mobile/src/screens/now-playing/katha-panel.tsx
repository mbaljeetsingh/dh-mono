/**
 * Katha in Now Playing (blueprint screen 7): the line the Giani is explaining,
 * since when, and the chapters, each a quote of a verse or a labelled stretch
 * such as "Shabad read in full". Tapping a chapter goes there.
 *
 * Chapters only show when they were made from the file at the URL now; for a
 * file that has moved on they would point at the wrong minutes.
 */
import type { Day } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { useEffect, useRef, type ComponentRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { player, usePlayer } from "@/audio/player";
import { clock } from "@/utils/timeline";

const c = palettes.dark;

export function KathaPanel({ day }: { day: Day }) {
  const chapters = usePlayer((s) => s.track?.audio.chapters ?? []);
  const trusted = usePlayer((s) => s.trusted);
  const lastModified = usePlayer((s) => s.lastModified);
  const current = usePlayer((s) => s.chapter);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const ys = useRef(new Map<number, number>());

  useEffect(() => {
    if (current === null) return;
    const y = ys.current.get(current);
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 80), animated: true });
  }, [current]);

  const chapter = current === null ? null : chapters[current];
  const verse = chapter?.verse === undefined ? null : day.verses[chapter.verse];

  if (!trusted) {
    return (
      <View className="flex-1 justify-center px-8">
        <Text style={{ color: c.mutedForeground }} className="text-center text-sm">
          {lastModified === null
            ? "Couldn't check which recording is at the link, so chapters are hidden. The Katha plays as it is."
            : lastModified
              ? "SGPC's Katha file has changed since these chapters were made, so they're hidden. The Katha plays as it is."
              : "Checking the recording…"}
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 gap-4 pt-4">
      <View className="mx-5 gap-2 rounded-2xl p-4" style={{ backgroundColor: c.card }}>
        <Text
          style={{ color: c.highlight }}
          className="text-xs font-semibold uppercase tracking-wider"
        >
          {chapter ? `Now explaining · since ${clock(chapter.start)}` : "Before the first chapter"}
        </Text>
        {verse ? (
          <>
            <Text
              style={{ color: c.verse, fontSize: 22, lineHeight: 34 }}
              className="font-gurmukhi-bold"
            >
              {verse.gurmukhi}
            </Text>
            {verse.translations.en ? (
              <Text style={{ color: c.verseTranslation }} className="text-sm leading-5">
                {verse.translations.en.text}
              </Text>
            ) : null}
          </>
        ) : chapter?.label ? (
          <Text style={{ color: c.foreground }} className="text-lg font-semibold">
            {chapter.label}
          </Text>
        ) : null}
      </View>

      <Text
        style={{ color: c.subtleForeground }}
        className="px-5 text-xs font-semibold uppercase tracking-wider"
      >
        Chapters
      </Text>
      <ScrollView ref={scroll} contentContainerClassName="px-3 pb-4">
        {chapters.map((ch, i) => {
          const on = i === current;
          const text = ch.verse !== undefined ? day.verses[ch.verse]?.gurmukhi : ch.label;
          return (
            <Pressable
              key={i}
              onLayout={(e) => ys.current.set(i, e.nativeEvent.layout.y)}
              onPress={() => player.seek(ch.start)}
              accessibilityState={{ selected: on }}
              className="flex-row items-center gap-3 rounded-lg px-2 py-2"
              style={on ? { backgroundColor: c.verseActiveFrom } : undefined}
            >
              <Text
                style={{ color: c.mutedForeground }}
                className="w-14 text-right text-xs tabular-nums"
              >
                {clock(ch.start)}
              </Text>
              <Text
                numberOfLines={1}
                style={{ color: on ? c.foreground : c.verseTranslation }}
                className={
                  ch.verse !== undefined ? "flex-1 font-gurmukhi-bold text-base" : "flex-1 text-sm"
                }
              >
                {text}
              </Text>
              {on ? (
                <View className="size-2 rounded-full" style={{ backgroundColor: c.highlight }} />
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
