/** Any day held, opened from the Calendar or Saved. */
import { Stack, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";

import { Segmented } from "@/components/segmented";
import { useDayRef } from "@/hooks/use-day";
import { PAGE_MODES, usePageMode } from "@/hooks/use-page-mode";
import { DayView } from "@/screens/day/day-view";
import { shortDate } from "@/utils/format-date";

export default function DayRoute() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const day = useDayRef(date);
  const [mode, setMode] = usePageMode();

  if (!day) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-8">
        <Stack.Screen options={{ title: "Not held" }} />
        <Text className="text-center text-base text-muted-foreground">
          The Hukamnama for this day isn't on this phone.
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          title: shortDate(day.date),
          headerRight: () => (
            <Segmented options={PAGE_MODES} value={mode} onChange={setMode} className="w-32" />
          ),
        }}
      />
      <DayView day={day} dayRef={day.date} mode={mode} />
    </View>
  );
}
