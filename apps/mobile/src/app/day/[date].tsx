/**
 * Any day, opened from the Calendar, Saved or a hukamnama.app/YYYY-MM-DD link (with its
 * `?line=` and `?t=`): fetched on first open, then kept on the phone.
 */
import { Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePlayer } from "@/audio/player";
import { AngSkeleton } from "@/components/ang-skeleton";
import { FloatingMiniPlayer } from "@/components/mini-player";
import { useDayLookup } from "@/hooks/use-day";
import { usePageMode } from "@/hooks/use-page-mode";
import { DayView } from "@/screens/day/day-view";
import { searchFromParams } from "@/utils/deep-link";
import { shortDate } from "@/utils/format-date";

export default function DayRoute() {
  const params = useLocalSearchParams<{ date: string }>();
  const { date } = params;
  const { day, status } = useDayLookup(date);
  const [mode] = usePageMode();
  const insets = useSafeAreaInsets();
  const playing = usePlayer((s) => s.track !== null);

  if (!day && status === "loading") {
    // The ScrollView is the screen's root, so iOS insets it below the large header.
    return (
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        scrollEnabled={false}
      >
        <Stack.Screen options={{ title: date ? shortDate(date) : "" }} />
        <AngSkeleton />
      </ScrollView>
    );
  }

  if (!day) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-8">
        <Stack.Screen options={{ title: date ? shortDate(date) : "" }} />
        <Text className="text-center text-base text-muted-foreground">
          {status === "missing"
            ? "There's no Hukamnama recorded for this day."
            : "Couldn't load this day. Check the connection and try again."}
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: shortDate(day.date) }} />
      <DayView day={day} dayRef={day.date} mode={mode} link={searchFromParams(params)} />
      {playing ? <FloatingMiniPlayer bottom={insets.bottom + 8} /> : null}
    </View>
  );
}
