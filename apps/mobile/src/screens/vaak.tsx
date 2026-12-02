/**
 * Vaak (blueprint screen 14): a shabad opened at random from Sri Guru Granth
 * Sahib Ji, in the same Ang view as Today, and "Take another Vaak".
 *
 * Taken once when the tab is first opened, then kept until asked for another:
 * a Vaak is read, not shuffled through.
 */
import { useEffect } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { Segmented } from "@/components/segmented";
import { VAAK } from "@/hooks/use-day";
import { PAGE_MODES, usePageMode } from "@/hooks/use-page-mode";
import { useColors } from "@/hooks/use-theme";
import { takeVaak, useVaak } from "@/hooks/use-vaak";

import { DayView } from "./day/day-view";

export function Vaak() {
  const day = useVaak((s) => s.day);
  const loading = useVaak((s) => s.loading);
  const error = useVaak((s) => s.error);
  const [mode, setMode] = usePageMode();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!day) void takeVaak();
  }, [day]);

  const another = (
    <Pressable
      accessibilityRole="button"
      onPress={() => void takeVaak()}
      disabled={loading}
      className="h-11 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
    >
      {loading ? (
        <ActivityIndicator color={colors.primaryForeground} />
      ) : (
        <Icon sf="arrow.clockwise" md="refresh" size={16} color={colors.primaryForeground} />
      )}
      <Text className="text-base font-semibold text-primary-foreground">
        {day ? "Take another Vaak" : "Take a Vaak"}
      </Text>
    </Pressable>
  );

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
        <View className="flex-1">
          <Text className="text-2xl font-bold text-foreground" accessibilityRole="header">
            Vaak
          </Text>
          <Text className="text-xs text-subtle-foreground">
            From all of Sri Guru Granth Sahib Ji
          </Text>
        </View>
        <Segmented options={PAGE_MODES} value={mode} onChange={setMode} className="w-36" />
      </View>
      {day ? (
        <DayView day={day} dayRef={VAAK} mode={mode} vaak above={another} />
      ) : (
        <View className="flex-1 justify-center gap-4 px-8">
          {error ? (
            <Text className="text-center text-base text-muted-foreground">{error}</Text>
          ) : null}
          {loading ? <ActivityIndicator /> : another}
        </View>
      )}
    </View>
  );
}
