/**
 * Any day, opened from the Calendar, Saved or a hukamnama.app/YYYY-MM-DD link (with its
 * `?line=` and `?t=`): fetched on first open, then kept on the phone. A sideways swipe
 * turns to the day before or after, as on Today.
 */
import { ARCHIVE_START, shiftDate } from "@dh/core";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Animated, ScrollView, Text, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePlayer } from "@/audio/player";
import { AngSkeleton } from "@/components/ang-skeleton";
import { FloatingMiniPlayer } from "@/components/mini-player";
import { useDayLookup, useTodayDate } from "@/hooks/use-day";
import { useDaySwipe } from "@/hooks/use-day-swipe";
import { usePageMode } from "@/hooks/use-page-mode";
import { DayView } from "@/screens/day/day-view";
import { searchFromParams } from "@/utils/deep-link";
import { titleDate } from "@/utils/format-date";

export default function DayRoute() {
  const params = useLocalSearchParams<{ date: string }>();
  const { date } = params;
  const { day, status } = useDayLookup(date);
  const [mode] = usePageMode();
  const insets = useSafeAreaInsets();
  const playing = usePlayer((s) => s.track !== null);
  const router = useRouter();
  const today = useTodayDate();
  const turn = (to: string) =>
    router.setParams({ date: to, line: undefined, t: undefined, audio: undefined });
  const swipe = useDaySwipe({
    onPrevious: date && date > ARCHIVE_START ? () => turn(shiftDate(date, -1)) : null,
    onNext: date && date < today ? () => turn(shiftDate(date, 1)) : null,
  });

  if (!day && status === "loading") {
    // Swipeable while it loads, so a slow day can be passed by.
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: date ? titleDate(date, today) : "" }} />
        <GestureDetector gesture={swipe.gesture}>
          <Animated.View className="flex-1" style={swipe.style}>
            <ScrollView contentInsetAdjustmentBehavior="automatic" scrollEnabled={false}>
              <AngSkeleton />
            </ScrollView>
          </Animated.View>
        </GestureDetector>
      </View>
    );
  }

  if (!day) {
    return (
      // Swipeable too, so a day with no Hukamnama isn't a dead end.
      <GestureDetector gesture={swipe.gesture}>
        <Animated.View
          className="flex-1 items-center justify-center bg-background px-8"
          style={swipe.style}
        >
          <Stack.Screen options={{ title: date ? titleDate(date, today) : "" }} />
          <Text className="text-center text-base text-muted-foreground">
            {status === "missing"
              ? "There's no Hukamnama recorded for this day."
              : "Couldn't load this day. Check the connection and try again."}
          </Text>
        </Animated.View>
      </GestureDetector>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: titleDate(day.date, today) }} />
      <GestureDetector gesture={swipe.gesture}>
        <Animated.View className="flex-1" style={swipe.style}>
          <DayView
            key={day.date}
            day={day}
            dayRef={day.date}
            mode={mode}
            link={searchFromParams(params)}
          />
        </Animated.View>
      </GestureDetector>
      {playing ? <FloatingMiniPlayer bottom={insets.bottom + 8} /> : null}
    </View>
  );
}
