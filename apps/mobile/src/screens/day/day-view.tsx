/**
 * A Hukamnama on its Ang page, as Lines (verse by verse, with translations)
 * or as one justified Page: Today, any day from the Calendar or Saved, and a
 * Vaak all read through this.
 *
 * While its audio plays, the verse being read lights and is kept in view,
 * unless the reader has just scrolled themselves. Below a dated day, "On this day" lists
 * the same date in earlier years.
 */
import type { Day } from "@dh/core";
import { useEffect, useRef, type ComponentRef, type ReactNode } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";

import { useLitVerse, usePlayer } from "@/audio/player";
import { AngMeta, AngPage } from "@/components/ang-page";
import { VerseWords } from "@/components/gurbani";
import type { DayRef } from "@/hooks/use-day";
import type { PageMode } from "@/hooks/use-page-mode";
import { useReadingSettings } from "@/hooks/use-reading-settings";
import { istTime } from "@/utils/format-date";
import { isHeading, rahaoVerses } from "@/utils/verse-roles";

import { ListenRow } from "./listen-row";
import { OnThisDay } from "./on-this-day";
import { PageText } from "./page-text";
import { VerseLine } from "./verse-line";

/** After the reader scrolls, leave the page where they put it for this long. */
const HANDS_OFF_MS = 4000;

export function DayView({
  day,
  dayRef,
  mode,
  vaak = false,
  above,
}: {
  day: Day;
  dayRef: DayRef;
  mode: PageMode;
  vaak?: boolean;
  /** Anything to set above the page (the Vaak's "Take another"). */
  above?: ReactNode;
}) {
  const [settings] = useReadingSettings();
  const lit = useLitVerse(day);
  const playing = usePlayer((s) => s.playing);
  const { height } = useWindowDimensions();

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const lines = useRef(new Map<number, ComponentRef<typeof View>>());
  const touchedAt = useRef(0);

  const rahao = rahaoVerses(day.verses);
  const hasHeading = isHeading(day.verses, 0);

  // Keep the lit line about a third of the way down, where the eye reads.
  useEffect(() => {
    if (lit === null || !playing || mode !== "lines") return;
    if (Date.now() - touchedAt.current < HANDS_OFF_MS) return;
    const line = lines.current.get(lit);
    if (!line || !content.current) return;
    line.measureLayout(content.current, (_x, y) => {
      scroll.current?.scrollTo({ y: Math.max(0, y - height * 0.3), animated: true });
    });
  }, [lit, playing, mode, height]);

  return (
    <ScrollView
      ref={scroll}
      contentInsetAdjustmentBehavior="automatic"
      onScrollBeginDrag={() => (touchedAt.current = Date.now())}
      onMomentumScrollEnd={() => (touchedAt.current = Date.now())}
    >
      <View ref={content} className="gap-3 px-4 pb-8">
        {above}
        {vaak ? null : (
          <View className="flex-row justify-between">
            <Text className="text-xs text-subtle-foreground">{day.place.name}</Text>
            {day.publishedAt ? (
              <Text className="text-xs text-subtle-foreground">
                Published {istTime(day.publishedAt)}
              </Text>
            ) : null}
          </View>
        )}

        <ListenRow day={day} vaak={vaak} />

        <AngPage>
          {settings.shabadInfo ? <AngMeta shabad={day.shabad} /> : null}
          {mode === "lines" ? (
            <View className="gap-3">
              {day.verses.map((verse, i) => (
                <VerseLine
                  key={verse.id}
                  ref={(view) => {
                    if (view) lines.current.set(i, view);
                    else lines.current.delete(i);
                  }}
                  dayRef={dayRef}
                  verse={verse}
                  index={i}
                  settings={settings}
                  rahao={rahao.has(i)}
                  heading={hasHeading && i === 0}
                  lit={lit === i}
                />
              ))}
            </View>
          ) : (
            <View className="gap-2">
              {hasHeading ? (
                <Text
                  className="text-center font-gurmukhi-bold text-verse"
                  style={{ fontSize: Math.round(settings.textSize * 0.8) }}
                >
                  <VerseWords
                    verse={day.verses[0]!}
                    visraam={settings.visraam}
                    larivaar={settings.larivaar}
                  />
                </Text>
              ) : null}
              <PageText
                dayRef={dayRef}
                verses={day.verses}
                from={hasHeading ? 1 : 0}
                settings={settings}
                lit={lit}
              />
            </View>
          )}
        </AngPage>

        {/* Keyed by date, so "Show all" starts folded again when Today moves on. */}
        {vaak ? null : <OnThisDay key={day.date} date={day.date} />}
      </View>
    </ScrollView>
  );
}
