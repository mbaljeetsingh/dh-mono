/**
 * In place of a day that isn't here: BaniDB has none for its date, or it couldn't be loaded,
 * and then a button to ask again. It said "try again" with nothing to tap, and the player had
 * no day to play, until another day was opened and this one came back to.
 */
import { Pressable, Text, View } from "react-native";

import { reloadDay, type DayRef } from "@/hooks/use-day";
import type { DayStatus } from "@/utils/days";

export function NoDay({ date, status }: { date: DayRef | undefined; status?: DayStatus }) {
  const missing = status === "missing";
  return (
    <View className="flex-1 items-center justify-center gap-4 px-8">
      <Text className="text-center text-base text-muted-foreground">
        {missing
          ? "There's no Hukamnama recorded for this day."
          : "Couldn't load this day. Check the connection and try again."}
      </Text>
      {missing || !date ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={() => reloadDay(date)}
          hitSlop={6}
          className="h-9 justify-center rounded-full bg-primary px-4 active:opacity-80"
        >
          <Text className="text-sm font-semibold text-primary-foreground">Try again</Text>
        </Pressable>
      )}
    </View>
  );
}
