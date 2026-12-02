/** Today (blueprint screens 4 and 4b): the newest Hukamnama, with the date as its title. */
import { Link } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { Segmented } from "@/components/segmented";
import { useToday } from "@/hooks/use-day";
import { PAGE_MODES, usePageMode } from "@/hooks/use-page-mode";
import { useColors } from "@/hooks/use-theme";
import { longDate, shortDate } from "@/utils/format-date";

import { DayView } from "./day/day-view";

export function Today() {
  const day = useToday();
  const [mode, setMode] = usePageMode();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
        <View className="flex-1">
          <Text className="text-2xl font-bold text-foreground" accessibilityRole="header">
            {shortDate(day.date)}
          </Text>
          <Text className="text-xs text-subtle-foreground">{longDate(day.date)}</Text>
        </View>
        <Segmented options={PAGE_MODES} value={mode} onChange={setMode} className="w-36" />
        <Link href="/settings" asChild>
          <Pressable accessibilityLabel="Settings" hitSlop={10} className="p-1">
            <Icon sf="gearshape" md="settings" color={colors.mutedForeground} />
          </Pressable>
        </Link>
      </View>
      <DayView day={day} dayRef={day.date} mode={mode} />
    </View>
  );
}
