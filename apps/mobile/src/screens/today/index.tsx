/**
 * Today (blueprint screens 4 and 4b): the Hukamnama on its Ang page, as Lines
 * (verse by verse, with translations) or as one justified Page.
 */
import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AngMeta, AngPage } from "@/components/ang-page";
import { VerseWords } from "@/components/gurbani";
import { Segmented } from "@/components/segmented";
import { useDay } from "@/hooks/use-day";
import { usePageMode, type PageMode } from "@/hooks/use-page-mode";
import { useReadingSettings } from "@/hooks/use-reading-settings";
import { useColors } from "@/hooks/use-theme";
import { istTime, longDate, shortDate } from "@/utils/format-date";
import { isHeading, rahaoVerses } from "@/utils/verse-roles";

import { PageText } from "./page-text";
import { VerseLine } from "./verse-line";

const MODES = [
  { value: "lines", label: "Lines" },
  { value: "page", label: "Page" },
] as const satisfies readonly { value: PageMode; label: string }[];

export function Today() {
  const day = useDay();
  const [settings] = useReadingSettings();
  const [mode, setMode] = usePageMode();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const rahao = rahaoVerses(day.verses);
  const hasHeading = isHeading(day.verses, 0);

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
        <View className="flex-1">
          <Text className="text-2xl font-bold text-foreground" accessibilityRole="header">
            {shortDate(day.date)}
          </Text>
          <Text className="text-xs text-subtle-foreground">{longDate(day.date)}</Text>
        </View>
        <Segmented options={MODES} value={mode} onChange={setMode} className="w-36" />
        <Link href="/settings" asChild>
          <Pressable accessibilityLabel="Settings" hitSlop={10} className="p-1">
            <SymbolView name="gearshape" tintColor={colors.mutedForeground} size={22} />
          </Pressable>
        </Link>
      </View>

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-2 px-4 pb-8"
      >
        <View className="flex-row justify-between">
          <Text className="text-xs text-subtle-foreground">{day.place.name}</Text>
          {day.publishedAt ? (
            <Text className="text-xs text-subtle-foreground">
              Published {istTime(day.publishedAt)}
            </Text>
          ) : null}
        </View>

        <AngPage>
          {settings.shabadInfo ? <AngMeta shabad={day.shabad} /> : null}
          {mode === "lines" ? (
            <View className="gap-3">
              {day.verses.map((verse, i) => (
                <VerseLine
                  key={verse.id}
                  verse={verse}
                  index={i}
                  settings={settings}
                  rahao={rahao.has(i)}
                  heading={hasHeading && i === 0}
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
              <PageText verses={day.verses} from={hasHeading ? 1 : 0} settings={settings} />
            </View>
          )}
        </AngPage>
      </ScrollView>
    </View>
  );
}
