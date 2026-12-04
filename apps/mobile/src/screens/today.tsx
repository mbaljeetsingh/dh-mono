/** Today (blueprint screens 4 and 4b): the newest Hukamnama, with the date as its title. */
import type { DaySearch } from "@dh/core";
import { Link } from "expo-router";
import { Settings2 } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandMark } from "@/components/brand-mark";
import { useToday } from "@/hooks/use-day";
import { usePageMode } from "@/hooks/use-page-mode";
import { useColors } from "@/hooks/use-theme";
import { longDate, shortDate } from "@/utils/format-date";
import { amritsarDate } from "@/utils/random-shabad";

import { DayView } from "./day/day-view";

export function Today({ link }: { link?: DaySearch }) {
  const day = useToday();
  const [mode] = usePageMode();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
        <BrandMark size={36} />
        <View className="flex-1">
          <Text className="text-2xl font-bold text-foreground" accessibilityRole="header">
            {shortDate(day.date)}
          </Text>
          <Text className="text-xs text-subtle-foreground">
            {/* Until the new day is out, Today still shows yesterday's: then its full date. */}
            {day.date === amritsarDate(new Date()) ? "Today's Hukamnama" : longDate(day.date)}
          </Text>
        </View>
        <Link href="/settings" asChild>
          <Pressable accessibilityLabel="Settings" hitSlop={10} className="p-1">
            <Settings2 size={22} color={colors.mutedForeground} />
          </Pressable>
        </Link>
      </View>
      <DayView day={day} dayRef={day.date} mode={mode} link={link} />
    </View>
  );
}
