/**
 * The same date in earlier years, newest first, one line each: the year and its Rahao
 * line, as on the web. Each row opens that day. Years not on the phone yet are fetched
 * (the site builds each on its first request and keeps it), so the list fills in as it's
 * read. A year BaniDB has nothing for drops out.
 */
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useOnThisDay } from "@/hooks/use-day";
import { longDate } from "@/utils/format-date";
import { onThisDayDates } from "@/utils/on-this-day";
import { featuredVerse } from "@/utils/verse-roles";

/** Years shown before "Show all": each one not held yet costs a BaniDB call (once, ever). */
const RECENT_YEARS = 5;

export function OnThisDay({ date }: { date: string }) {
  const router = useRouter();
  const [all, setAll] = useState(false);
  const dates = useMemo(() => onThisDayDates(date), [date]);
  const rows = useOnThisDay(all ? dates : dates.slice(0, RECENT_YEARS));
  if (rows.length === 0) return null;

  return (
    <View className="gap-2 pt-2">
      <Text
        className="px-2 text-xs font-semibold uppercase tracking-wider text-subtle-foreground"
        accessibilityRole="header"
      >
        On this day
      </Text>
      <View>
        {rows.map(({ date: d, day }) => (
          <Pressable
            key={d}
            accessibilityRole="link"
            accessibilityLabel={longDate(d)}
            onPress={() => router.push({ pathname: "/day/[date]", params: { date: d } })}
            className="min-h-11 flex-row items-center gap-3 rounded-lg px-2 py-2 active:bg-muted"
          >
            <Text className="w-10 text-xs font-semibold tabular-nums text-subtle-foreground">
              {d.slice(0, 4)}
            </Text>
            {day ? (
              <Text numberOfLines={1} className="flex-1 font-gurmukhi text-base text-verse">
                {day.verses[featuredVerse(day.verses)]!.gurmukhi}
              </Text>
            ) : (
              <View className="h-3.5 flex-1 rounded bg-muted" />
            )}
          </Pressable>
        ))}
      </View>
      {!all && dates.length > RECENT_YEARS ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll(true)}
          className="self-start rounded-lg px-2 py-1.5 active:bg-muted"
        >
          <Text className="text-sm text-muted-foreground">Show all {dates.length} years</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
