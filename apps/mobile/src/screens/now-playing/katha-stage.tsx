/**
 * Katha in Now Playing: the same stage as the recitation. One big line, the
 * line the Giani is explaining, with the chapters before and after dimmed. The
 * chapter list itself is behind the button beside the transport (StopList).
 *
 * The Katha opens with the whole shabad read through (a labelled chapter with
 * no single verse). For it the stage shows the Rahao line, the shabad's centre,
 * under "Reading the full shabad", rather than an English label where the
 * Gurbani goes.
 */
import type { Chapter, Day } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { Text, View } from "react-native";

import { usePlayer } from "@/audio/player";
import { LitWash } from "@/components/lit-wash";
import { featuredVerse } from "@/utils/verse-roles";

const c = palettes.dark;

const isFullReading = (ch: Chapter | undefined) =>
  !!ch?.label && ch.verse === undefined && /in full/i.test(ch.label);

export function KathaStage({ day }: { day: Day }) {
  const chapters = usePlayer((s) => s.track?.audio.chapters) ?? [];
  const current = usePlayer((s) => s.chapter);

  const chapter = current === null ? undefined : chapters[current];
  const fullReading = isFullReading(chapter);
  const shown =
    chapter?.verse !== undefined ? chapter.verse : fullReading ? featuredVerse(day.verses) : null;
  const verse = shown === null ? undefined : day.verses[shown];
  const caption = !chapter
    ? "The Katha begins shortly…"
    : chapter.verse !== undefined
      ? "Now explaining"
      : fullReading
        ? "Reading the full shabad"
        : (chapter.label ?? "");

  const before = current !== null && current > 0 ? chapters[current - 1] : undefined;
  const after = current === null ? chapters[0] : chapters[current + 1];

  return (
    <View className="flex-1 justify-center gap-6 px-6">
      <Dim day={day} chapter={before} />
      <View className="gap-2 py-3 pl-4 pr-3">
        <LitWash lit={chapter?.verse !== undefined} colors={c} />
        <Text style={{ color: c.subtleForeground }} className="text-xs">
          {caption}
        </Text>
        {verse ? (
          <>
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
          </>
        ) : null}
      </View>
      <Dim day={day} chapter={after} />
    </View>
  );
}

function Dim({ day, chapter }: { day: Day; chapter: Chapter | undefined }) {
  const gurmukhi = chapter?.verse !== undefined ? day.verses[chapter.verse]?.gurmukhi : undefined;
  return (
    <Text
      numberOfLines={2}
      style={{
        color: c.mutedForeground,
        opacity: 0.55,
        fontSize: gurmukhi ? 19 : 15,
        lineHeight: 30,
        minHeight: 30,
      }}
      className={gurmukhi ? "px-4 font-gurmukhi-bold" : "px-4"}
    >
      {gurmukhi ?? (isFullReading(chapter) ? "Reading the full shabad" : (chapter?.label ?? ""))}
    </Text>
  );
}
