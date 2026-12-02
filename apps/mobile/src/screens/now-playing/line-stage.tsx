/**
 * One big line at a time, the one before and after dimmed (blueprint screen 6).
 *
 * Neighbours come from the timing entries, not verse order: after the second
 * reading of verse 4 comes the Rahao, as the reader reads it. Between lines
 * the line just read stays up, unlit, rather than blanking the stage.
 */
import type { Day } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { Text, View } from "react-native";

import { usePlayer } from "@/audio/player";
import { LitWash } from "@/components/lit-wash";
import { entryIndexAt } from "@/utils/timeline";

const c = palettes.dark;

export function LineStage({ day }: { day: Day }) {
  const lines = usePlayer((s) => s.track?.audio.lines ?? []);
  const entry = usePlayer((s) =>
    s.track?.audio.lines ? entryIndexAt(s.track.audio.lines, s.position) : -1,
  );
  const lit = usePlayer((s) => s.verse !== null);

  const i = Math.max(entry, 0);
  const current = lines[i]?.verse ?? 0;
  const before = entry > 0 ? lines[i - 1]?.verse : undefined;
  const after = entry >= 0 ? lines[i + 1]?.verse : lines[0]?.verse;
  const verse = day.verses[current]!;

  return (
    <View className="flex-1 justify-center gap-6 px-6">
      <Dim text={before === undefined ? "" : day.verses[before]?.gurmukhi} />
      <View className="gap-2 py-3 pl-4 pr-3">
        <LitWash lit={lit} colors={c} />
        <Text
          style={{ color: c.verse, fontSize: 30, lineHeight: 46 }}
          className="font-gurmukhi-bold"
          accessibilityLiveRegion="polite"
        >
          {verse.gurmukhi}
        </Text>
        {verse.translations.en ? (
          <Text style={{ color: c.verseTranslation }} className="text-base leading-6">
            {verse.translations.en.text}
          </Text>
        ) : null}
      </View>
      <Dim
        text={
          after === undefined || (after === current && entry < 0) ? "" : day.verses[after]?.gurmukhi
        }
      />
    </View>
  );
}

function Dim({ text }: { text: string | undefined }) {
  return (
    <Text
      numberOfLines={2}
      style={{
        color: c.mutedForeground,
        opacity: 0.55,
        fontSize: 19,
        lineHeight: 30,
        minHeight: 30,
      }}
      className="px-4 font-gurmukhi-bold"
    >
      {text ?? ""}
    </Text>
  );
}
