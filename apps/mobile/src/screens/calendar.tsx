/**
 * Calendar (blueprint screen 11): month by month back to 2002, with the Sikh
 * calendar marked on it. Any date up to today opens its Hukamnama (fetched on
 * first open); dates already on the phone are bold. Nothing after today.
 *
 * The marks are SGPC's Jantri (`@dh/core`), Darbar Sahib's own calendar.
 */
import { useRouter } from "expo-router";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { useColors } from "@/hooks/use-theme";
import {
  addMonths,
  comingUp,
  monthGrid,
  monthOf,
  monthTitle,
  observancesOn,
  type ObservanceKind,
} from "@/utils/calendar";
import { useHeldDates, useTodayDate } from "@/hooks/use-day";
import { ARCHIVE_START } from "@/utils/days";
import { shortDate } from "@/utils/format-date";
import type { Palette } from "@dh/tokens/colors";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

const LEGEND: { kind: ObservanceKind; label: string }[] = [
  { kind: "gurpurab", label: "Gurpurab" },
  { kind: "sangrand", label: "Sangrand" },
  { kind: "masya", label: "Masya / Puranmashi" },
  { kind: "bhagat", label: "Bhagat Sahiban" },
];

/** The same colours as the website's calendar. Historical days get no dot. */
function markColor(kind: ObservanceKind, c: Palette): string | null {
  if (kind === "gurpurab") return c.primary;
  if (kind === "sangrand") return c.highlight;
  if (kind === "masya" || kind === "puranmashi") return c.mutedForeground;
  if (kind === "bhagat") return c.success;
  return null;
}

export function Calendar() {
  const router = useRouter();
  const colors = useColors();
  const held = useHeldDates();
  const today = useTodayDate();
  const [month, setMonth] = useState(monthOf(today));
  const weeks = monthGrid(month);
  const upcoming = comingUp(today, 4);
  const first = monthOf(ARCHIVE_START);
  const last = monthOf(today);
  const atFirst = month.year === first.year && month.month === first.month;
  const atLast = month.year === last.year && month.month === last.month;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-5 px-4 pb-28 pt-2"
    >
      <View className="flex-row items-center justify-between">
        <Text className="text-2xl font-bold text-foreground" accessibilityRole="header">
          Calendar
        </Text>
        <Pressable
          accessibilityLabel="Go to today"
          disabled={atLast}
          onPress={() => setMonth(last)}
          className="rounded-full border border-border px-3 py-1"
          style={{ opacity: atLast ? 0.4 : 1 }}
        >
          <Text className="text-sm font-semibold text-foreground">Today</Text>
        </Pressable>
      </View>
      <View className="flex-row items-center">
        <Pressable
          accessibilityLabel="Previous month"
          hitSlop={10}
          disabled={atFirst}
          onPress={() => setMonth(addMonths(month, -1))}
          className="p-2"
          style={{ opacity: atFirst ? 0.3 : 1 }}
        >
          <ChevronLeft size={20} color={colors.foreground} />
        </Pressable>
        <Text className="flex-1 text-center text-lg font-semibold text-foreground">
          {monthTitle(month)}
        </Text>
        <Pressable
          accessibilityLabel="Next month"
          hitSlop={10}
          disabled={atLast}
          onPress={() => setMonth(addMonths(month, 1))}
          className="p-2"
          style={{ opacity: atLast ? 0.3 : 1 }}
        >
          <ChevronRight size={20} color={colors.foreground} />
        </Pressable>
      </View>

      <View className="gap-1">
        <View className="flex-row">
          {WEEKDAYS.map((d, i) => (
            <Text key={i} className="flex-1 text-center text-xs text-subtle-foreground">
              {d}
            </Text>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} className="flex-row">
            {week.map((date, i) => {
              if (!date) return <View key={i} className="h-12 flex-1" />;
              const has = held.has(date);
              const open = date >= ARCHIVE_START && date <= today;
              // One dot per kind (Masya and Puranmashi share one), at most three.
              const colors_ = [
                ...new Set(observancesOn(date).map((o) => markColor(o.kind, colors))),
              ]
                .filter((c): c is string => !!c)
                .slice(0, 3);
              const marks = observancesOn(date);
              const isToday = date === today;
              return (
                <Pressable
                  key={date}
                  disabled={!open}
                  accessibilityLabel={`${shortDate(date)}${has ? ", Hukamnama held" : ""}${marks.map((m) => `, ${m.en}`).join("")}`}
                  onPress={() => router.push({ pathname: "/day/[date]", params: { date } })}
                  className="h-12 flex-1 items-center justify-center gap-0.5"
                  style={{ opacity: open ? 1 : 0.35 }}
                  accessibilityState={{ disabled: !open }}
                >
                  <View
                    className="size-8 items-center justify-center rounded-full"
                    style={
                      isToday
                        ? { backgroundColor: colors.primary }
                        : has
                          ? { backgroundColor: colors.muted }
                          : undefined
                    }
                  >
                    <Text
                      className="text-sm tabular-nums"
                      style={{
                        color: isToday
                          ? colors.primaryForeground
                          : open
                            ? colors.foreground
                            : colors.subtleForeground,
                        fontWeight: has ? "600" : "400",
                      }}
                    >
                      {Number(date.slice(8))}
                    </Text>
                  </View>
                  <View className="h-1.5 flex-row gap-0.5">
                    {colors_.map((c) => (
                      <View
                        key={c}
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View className="flex-row flex-wrap gap-x-4 gap-y-1">
        {LEGEND.map((l) => (
          <View key={l.kind} className="flex-row items-center gap-1.5">
            <View
              className="size-2 rounded-full"
              style={{ backgroundColor: markColor(l.kind, colors) ?? undefined }}
            />
            <Text className="text-xs text-muted-foreground">{l.label}</Text>
          </View>
        ))}
      </View>
      <Text className="text-xs text-subtle-foreground">
        From SGPC's Nanakshahi Jantri. Days in bold are already on this phone; any day up to today
        opens.
      </Text>

      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wider text-subtle-foreground">
          Coming up
        </Text>
        <View className="gap-px overflow-hidden rounded-xl bg-border">
          {upcoming.map((o) => (
            <View key={o.en + o.date} className="flex-row items-center gap-3 bg-card px-4 py-3">
              <View
                className="size-2 rounded-full"
                style={{ backgroundColor: markColor(o.kind, colors) ?? undefined }}
              />
              <Text className="flex-1 text-base text-foreground">{o.en}</Text>
              <Text className="text-sm text-muted-foreground">
                {shortDate(o.date)}
                {o.until ? ` – ${Number(o.until.slice(8))}` : ""}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}
