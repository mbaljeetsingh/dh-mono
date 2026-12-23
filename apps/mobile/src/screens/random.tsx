/**
 * Random: a shabad opened at random from Sri Guru Granth Sahib Ji, in the same Ang view as
 * Today. Kept until another is asked for, so it stays put while switching tabs.
 */
import { Shuffle } from "lucide-react-native";
import { useEffect } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AngSkeleton } from "@/components/ang-skeleton";
import { RANDOM } from "@/hooks/use-day";
import { usePageMode } from "@/hooks/use-page-mode";
import { takeRandom, useRandom } from "@/hooks/use-random";
import { useColors } from "@/hooks/use-theme";

import { DayView } from "./day/day-view";

export function Random() {
  const day = useRandom((s) => s.day);
  const loading = useRandom((s) => s.loading);
  const error = useRandom((s) => s.error);
  const [mode] = usePageMode();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!day) void takeRandom();
  }, [day]);

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="px-4 pb-2 pt-2">
        <Text className="text-2xl font-bold text-foreground" accessibilityRole="header">
          Random
        </Text>
        <Text className="text-xs text-subtle-foreground">
          A shabad from Sri Guru Granth Sahib Ji
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: loading }}
        disabled={loading}
        onPress={() => void takeRandom()}
        className="mx-4 mb-2 h-11 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
        style={loading ? { opacity: 0.6 } : undefined}
      >
        <Shuffle size={18} color={colors.primaryForeground} />
        <Text className="text-[15px] font-semibold text-primary-foreground">Another shabad</Text>
      </Pressable>
      {error ? (
        <Text className="px-8 py-4 text-center text-base text-muted-foreground">{error}</Text>
      ) : null}
      {day ? (
        <DayView
          key={day.shabad.id}
          day={day}
          dayRef={RANDOM}
          mode={mode}
          random
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={() => void takeRandom()} />
          }
        />
      ) : error ? null : (
        <AngSkeleton />
      )}
    </View>
  );
}
