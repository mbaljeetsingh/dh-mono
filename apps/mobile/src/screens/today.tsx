/**
 * Today (blueprint screens 4 and 4b): the newest Hukamnama, with the date as its title.
 *
 * Other days are a swipe away, as pages of the Ang: right for the day before, left for the
 * day after; away from today, the line under the date, tapping the Today tab again, or tapping
 * an alert about the newest day takes you back. The header itself never grows: a phone has no room for arrows, and the Calendar
 * is there for jumping further.
 */
import { amritsarDate, ARCHIVE_START, shiftDate, type DaySearch } from "@dh/core";
import { Link, useIsFocused, useNavigation } from "expo-router";
import { Settings2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AngSkeleton } from "@/components/ang-skeleton";
import { BrandMark } from "@/components/brand-mark";
import { NoDay } from "@/components/no-day";
import { ScreenTitle } from "@/components/screen-title";
import {
  backToTodayStore,
  refreshDay,
  turnedDayStore,
  useDayLookup,
  useToday,
  useTodayFailed,
} from "@/hooks/use-day";
import { useDaySwipe } from "@/hooks/use-day-swipe";
import { usePageMode } from "@/hooks/use-page-mode";
import { useColors } from "@/hooks/use-theme";
import { linkKey } from "@/utils/deep-link";
import { longDate, shortDate } from "@/utils/format-date";
import { mmkv } from "@/utils/storage";

import { DayView } from "./day/day-view";

/** Set once the page has shown, by sliding, that it can be swiped. */
const SWIPE_HINT_KEY = "dh:swipe-hint-seen";

export function Today({ link }: { link?: DaySearch }) {
  const today = useToday();
  const [mode] = usePageMode();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  // The day turned to, or none for the newest. Each turn is kept with the link it was made
  // under, so a new link with a line or a moment (which means the newest day) brings Today
  // back. A plain hukamnama.app/ link carries nothing to tell it from the last one.
  const under = link ? linkKey(today.date, link) : null;
  const [turned, setTurned] = useState<{ date: string; under: string | null } | null>(null);
  const picked = turned && turned.under === under ? turned.date : null;
  // A link is acted on once: the page for today mounts again after a turn and back, and
  // must not cue the link's moment again over what is playing by then.
  const [used, setUsed] = useState<string | null>(null);
  const shown = picked ?? today.date;
  const focused = useIsFocused();
  const other = useDayLookup(picked ?? undefined);
  const day = picked ? other.day : today;

  // Tell the idle player which day is on screen, while Today is.
  useEffect(() => {
    turnedDayStore.setState({ date: focused ? picked : null });
  }, [focused, picked]);
  useEffect(() => () => turnedDayStore.setState({ date: null }), []);

  const go = (date: string) => {
    if (under) setUsed(under);
    setTurned(date >= today.date ? null : { date, under });
  };
  const back = () => setTurned(null);
  // A tapped alert about the newest day (use-alerts.ts).
  useEffect(() => backToTodayStore.subscribe(() => setTurned(null)), []);

  // Tapping the Today tab while on it: back to today, as a tab tapped again goes to its top.
  // The press is told before the tab changes, so being focused then means it was a second tap.
  const navigation = useNavigation();
  useEffect(
    () =>
      navigation.addListener("tabPress" as never, () => {
        if (navigation.isFocused()) setTurned(null);
      }),
    [navigation],
  );
  const swipe = useDaySwipe({
    onPrevious: shown > ARCHIVE_START ? () => go(shiftDate(shown, -1)) : null,
    onNext: shown < today.date ? () => go(shiftDate(shown, 1)) : null,
  });

  // Once, the first time: slide a little and say so.
  // Only once Today is in front: on first launch the welcome screen covers it.
  const [hint, setHint] = useState(() => !mmkv.getBoolean(SWIPE_HINT_KEY));
  useEffect(() => {
    if (!hint || !focused) return;
    mmkv.set(SWIPE_HINT_KEY, true);
    const nudge = setTimeout(swipe.nudge, 900);
    const done = setTimeout(() => setHint(false), 6000);
    return () => {
      clearTimeout(nudge);
      clearTimeout(done);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [focused]);

  const isToday = !picked;
  const isNewest = today.date === amritsarDate(new Date());
  // Said only over an older day: today's, once here, is worth reading whatever failed since.
  const failed = useTodayFailed() && !isNewest;

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
        <BrandMark size={36} />
        <View className="flex-1">
          <ScreenTitle>{shortDate(shown)}</ScreenTitle>
          {isToday && failed ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => refreshDay(null)}
              hitSlop={6}
              className="active:opacity-60"
            >
              <Text numberOfLines={1} className="text-xs text-subtle-foreground">
                Couldn't load today's ·{" "}
                <Text className="font-semibold text-primary">Try again</Text>
              </Text>
            </Pressable>
          ) : isToday ? (
            <Text numberOfLines={1} className="text-xs text-subtle-foreground">
              {hint && focused
                ? "Swipe for other days"
                : // Until the new day is out, Today still shows yesterday's: then its full date.
                  isNewest
                  ? "Today's Hukamnama · Sri Darbar Sahib"
                  : longDate(today.date)}
            </Text>
          ) : (
            <Pressable accessibilityRole="button" onPress={back} hitSlop={6}>
              <Text className="text-xs font-semibold text-primary">Back to today ›</Text>
            </Pressable>
          )}
        </View>
        <Link href="/settings" asChild>
          <Pressable accessibilityLabel="Settings" hitSlop={10} className="p-1">
            <Settings2 size={22} color={colors.mutedForeground} />
          </Pressable>
        </Link>
      </View>
      <GestureDetector gesture={swipe.gesture}>
        <Animated.View className="flex-1" style={swipe.style}>
          {day ? (
            <DayView
              key={day.date}
              day={day}
              dayRef={day.date}
              mode={mode}
              link={isToday && under !== used ? link : undefined}
            />
          ) : other.status === "loading" ? (
            <AngSkeleton />
          ) : (
            <NoDay date={shown} status={other.status} />
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
