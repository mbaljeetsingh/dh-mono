/** Any day, opened from the Calendar or Saved: fetched on first open, then kept on the phone. */
import { Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";

import { useDayLookup } from "@/hooks/use-day";
import { usePageMode } from "@/hooks/use-page-mode";
import { DayView } from "@/screens/day/day-view";
import { shortDate } from "@/utils/format-date";

export default function DayRoute() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { day, status } = useDayLookup(date);
  const [mode] = usePageMode();

  if (!day) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-8">
        <Stack.Screen options={{ title: date ? shortDate(date) : "" }} />
        {status === "loading" ? (
          <ActivityIndicator accessibilityLabel="Loading the Hukamnama" />
        ) : (
          <Text className="text-center text-base text-muted-foreground">
            {status === "missing"
              ? "There's no Hukamnama recorded for this day."
              : "Couldn't load this day. Check the connection and try again."}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: shortDate(day.date) }} />
      <DayView day={day} dayRef={day.date} mode={mode} />
    </View>
  );
}
