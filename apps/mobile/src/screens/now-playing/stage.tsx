/**
 * What the recitation and the Katha share on this screen: the line being read or explained,
 * large, with the meanings the reader has chosen, and the stops either side of it, each a
 * button with its time.
 */
import { formatTime, translatorName, type Day, type Translation } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";

import { player } from "@/audio/player";
import { VerseWords } from "@/components/gurbani";
import { LitWash } from "@/components/lit-wash";
import { useReadingSettings } from "@/hooks/use-reading-settings";

const c = palettes.dark;

const GAP = 16;
/** A stop's time and padding, and then each row of its text. */
const STOP_TOP = 24;
const STOP_ROW = 29;

export interface Stop {
  start: number;
  verse?: number;
  label?: string;
}

export function Stage({
  day,
  verse: index,
  caption,
  lit,
  before,
  after,
}: {
  day: Day;
  verse: number;
  caption?: string;
  lit: boolean;
  before: Stop | undefined;
  after: Stop | undefined;
}) {
  const [settings] = useReadingSettings();
  const { fontScale } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const [lineHeight, setLineHeight] = useState(0);
  const verse = day.verses[index]!;
  const { en, pa } = verse.translations;

  // A new line starts at its top, however far down the last one was read.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [index]);

  // A long line and its meanings can need the whole stage: the stops either side then
  // keep one row, or go, and past that the line itself scrolls.
  const room = (height - lineHeight) / 2 - GAP - STOP_TOP * fontScale;
  const rows = Math.min(2, Math.floor(room / (STOP_ROW * fontScale)));

  return (
    <View
      className="flex-1 justify-center px-6"
      style={{ gap: GAP }}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
    >
      {rows > 0 ? <StopButton day={day} stop={before} rows={rows} above /> : null}
      <ScrollView
        ref={scroll}
        style={{ flexGrow: 0, flexShrink: 1 }}
        alwaysBounceVertical={false}
        onContentSizeChange={(_width, h) => setLineHeight(h)}
      >
        <View className="gap-2 py-3 pl-4 pr-3">
          <LitWash lit={lit} colors={c} />
          {caption ? (
            <Text style={{ color: c.subtleForeground }} className="text-xs">
              {caption}
            </Text>
          ) : null}
          <Text
            style={{ color: c.verse, fontSize: 30, lineHeight: 46 }}
            className="font-gurmukhi-bold"
            accessibilityLanguage="pa"
            accessibilityLiveRegion="polite"
          >
            <VerseWords
              verse={verse}
              visraam={settings.visraam}
              larivaar={settings.larivaar}
              dark
            />
          </Text>
          {settings.englishTranslation && en ? <Meaning t={en} /> : null}
          {settings.punjabiTranslation && pa ? <Meaning t={pa} punjabi /> : null}
        </View>
      </ScrollView>
      {rows > 0 ? <StopButton day={day} stop={after} rows={rows} /> : null}
    </View>
  );
}

/** What the line means, and whose words those are. */
function Meaning({ t, punjabi = false }: { t: Translation; punjabi?: boolean }) {
  const by = translatorName(t.source);
  return (
    <Text
      style={{ color: c.verseTranslation }}
      className={`text-base leading-6 ${punjabi ? "font-gurmukhi" : ""}`}
      accessibilityLanguage={punjabi ? "pa" : undefined}
    >
      {t.text}
      {by ? (
        <Text style={{ color: c.mutedForeground }} className="text-xs">
          {"  "}({by})
        </Text>
      ) : null}
    </Text>
  );
}

function StopButton({
  day,
  stop,
  rows,
  above = false,
}: {
  day: Day;
  stop: Stop | undefined;
  rows: number;
  /** Before the line being read: its text sits next to that line. */
  above?: boolean;
}) {
  const [settings] = useReadingSettings();
  const { fontScale } = useWindowDimensions();
  const verse = stop?.verse === undefined ? undefined : day.verses[stop.verse];
  const ink = { color: c.mutedForeground };
  return (
    // As tall with one row, or none, so the line between them doesn't move.
    <View
      className={above ? "justify-end" : ""}
      style={{ height: (STOP_TOP + rows * STOP_ROW) * fontScale }}
    >
      {stop ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Goes there"
          accessibilityLanguage={verse ? "pa" : undefined}
          onPress={() => player.seek(stop.start)}
          className="px-4 py-1 opacity-78 active:opacity-50"
        >
          <Text style={ink} className="text-xs leading-4 tabular-nums">
            {formatTime(stop.start)}
          </Text>
          {verse ? (
            <Text
              numberOfLines={rows}
              style={{ ...ink, fontSize: 19, lineHeight: STOP_ROW }}
              className="font-gurmukhi-bold"
            >
              <VerseWords verse={verse} visraam={false} larivaar={settings.larivaar} />
            </Text>
          ) : (
            <Text numberOfLines={rows} style={{ ...ink, fontSize: 15, lineHeight: STOP_ROW }}>
              {stop.label}
            </Text>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}
