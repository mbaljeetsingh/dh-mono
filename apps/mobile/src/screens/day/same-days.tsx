/**
 * The other days this Hukamnama came, verse for verse, as on the website. A date opens its day
 * and plays nothing: some old recordings are missing at SGPC. Nothing at all if it came on no
 * other day.
 */
import { datesByYear, SameDays as SameDates } from "@dh/core";
import { useRouter } from "expo-router";
import { ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";

import { useSiteList } from "@/hooks/use-site-list";
import { useColors } from "@/hooks/use-theme";
import { dayAndMonth, longDate } from "@/utils/format-date";

/** Dates shown before "Show all", then years shown before "Earlier years". */
const RECENT_DAYS = 5;
const RECENT_YEARS = 2;

export function SameDays({ date }: { date: string }) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const { list: dates } = useSiteList(`days/${date}/same`, SameDates);
  const [all, setAll] = useState(false);
  const [earlier, setEarlier] = useState(false);
  if (dates.length === 0) return null;
  const years = datesByYear(dates);
  return (
    <View className="mt-2 rounded-2xl bg-muted p-4">
      <Text
        className="text-[17px] font-semibold leading-[22px] text-foreground"
        accessibilityRole="header"
      >
        This Hukamnama on other days
      </Text>
      <Text className="mt-0.5 text-[13.5px] leading-[19px] text-muted-foreground">
        Each has its own recitation, and most have their own Katha.
      </Text>
      {all ? (
        <View className="mt-3 gap-2">
          {years.slice(0, earlier ? undefined : RECENT_YEARS).map((y) => (
            <View key={y.year} className="flex-row">
              <Text
                className="text-[13px] font-semibold leading-[36px] tabular-nums text-subtle-foreground"
                style={{ width: 40 * fontScale }}
              >
                {y.year}
              </Text>
              <View className="flex-1 flex-row flex-wrap gap-2">
                {y.dates.map((d) => (
                  <DayPill key={d} date={d} text={dayAndMonth(d)} />
                ))}
              </View>
            </View>
          ))}
          {!earlier && years.length > RECENT_YEARS ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setEarlier(true)}
              className="min-h-[36px] flex-row items-center gap-1 self-start active:opacity-60"
            >
              <Text className="text-[14px] font-semibold text-primary">Earlier years</Text>
              <ChevronDown size={16} color={colors.primary} />
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {dates.slice(0, RECENT_DAYS).map((d) => (
            <DayPill key={d} date={d} text={`${dayAndMonth(d)} ${d.slice(0, 4)}`} />
          ))}
          {dates.length > RECENT_DAYS ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setAll(true)}
              className="min-h-[36px] justify-center px-3 active:opacity-60"
            >
              <Text className="text-[14px] font-semibold text-primary">Show all</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

function DayPill({ date, text }: { date: string; text: string }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={longDate(date)}
      onPress={() => router.push({ pathname: "/day/[date]", params: { date } })}
      className="min-h-[36px] justify-center rounded-full border border-border bg-background px-3 active:bg-muted"
    >
      <Text className="text-[14px] font-medium tabular-nums text-foreground">{text}</Text>
    </Pressable>
  );
}
