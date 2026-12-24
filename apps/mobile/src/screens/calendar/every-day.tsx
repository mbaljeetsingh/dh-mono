/**
 * The month as a list, newest first: each day by its line of Gurbani, for finding a Hukamnama
 * half remembered, with what the day is in SGPC's Jantri. A row opens its day.
 */
import { MonthDays, summaryDetail } from "@dh/core";
import { useRouter } from "expo-router";
import { Pressable, Text, useWindowDimensions, View } from "react-native";

import { useHeldDays, useTodayDate } from "@/hooks/use-day";
import { useSiteList } from "@/hooks/use-site-list";
import { useColors } from "@/hooks/use-theme";
import { isoMonth, type Month, monthRows } from "@/utils/calendar";
import { longDate, weekday } from "@/utils/format-date";

import { markColor } from "./mark-color";

export function EveryDay({ month }: { month: Month }) {
  const router = useRouter();
  const colors = useColors();
  const today = useTodayDate();
  const held = useHeldDays();
  const { fontScale } = useWindowDimensions();
  const { list, loading } = useSiteList(`months/${isoMonth(month)}`, MonthDays, today);
  const rows = monthRows(month, today, list, held);
  // An old month the site hasn't listed yet: a column of bare dates says nothing the grid doesn't.
  if (!loading && !rows.some((row) => row.day || row.label)) return null;
  return (
    <View>
      {rows.map(({ date, day, label }) => (
        <Pressable
          key={date}
          accessibilityRole="link"
          accessibilityLabel={[longDate(date), day?.line, day && summaryDetail(day), label?.text]
            .filter(Boolean)
            .join(", ")}
          onPress={() => router.push({ pathname: "/day/[date]", params: { date } })}
          className="flex-row gap-3 border-b border-border px-1 py-3 active:bg-muted"
        >
          <View className="items-center" style={{ width: 36 * fontScale }}>
            <Text className="text-[18px] font-semibold leading-6 tabular-nums text-foreground">
              {Number(date.slice(8))}
            </Text>
            <Text className="text-xs text-muted-foreground">{weekday(date)}</Text>
          </View>
          <View className="min-w-0 flex-1">
            {day ? (
              <>
                <Text
                  numberOfLines={1}
                  className="font-gurmukhi-bold text-[17px] leading-[25px] text-verse"
                >
                  {day.line}
                </Text>
                <Text numberOfLines={1} className="text-xs text-subtle-foreground">
                  {summaryDetail(day)}
                </Text>
              </>
            ) : loading ? (
              <View className="my-3 h-3.5 w-4/5 rounded bg-muted" />
            ) : null}
            {label ? (
              <View className="mt-1 flex-row gap-2">
                <View
                  className="mt-[5px] size-2 rounded-full"
                  style={{ backgroundColor: markColor(label.kind, colors) ?? colors.border }}
                />
                <Text className="flex-1 text-[13px] font-medium leading-[18px] text-foreground">
                  {label.text}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}
