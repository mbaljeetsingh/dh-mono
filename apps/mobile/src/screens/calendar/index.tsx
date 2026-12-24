/**
 * Calendar (blueprint screen 11): month by month back to 2002, with the Sikh
 * calendar marked on it, and under it the month as a list. Any date up to today
 * opens its Hukamnama (fetched on first open); dates already on the phone are
 * bold. Nothing after today.
 *
 * The marks are SGPC's Jantri (`@dh/core`), Darbar Sahib's own calendar.
 */
import { ARCHIVE_START, nanakshahiMonths } from "@dh/core";
import { useRouter } from "expo-router";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useMMKVBoolean } from "react-native-mmkv";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Segmented } from "@/components/segmented";
import { useHeldDays, useTodayDate } from "@/hooks/use-day";
import { useColors } from "@/hooks/use-theme";
import {
  addMonths,
  isoMonth,
  monthGrid,
  monthOf,
  monthTitle,
  observancesInMonth,
  observancesOn,
  type ObservanceKind,
} from "@/utils/calendar";
import { shortDate } from "@/utils/format-date";
import { mmkv } from "@/utils/storage";

import { EveryDay } from "./every-day";
import { ImportantDays } from "./important-days";
import { markColor } from "./mark-color";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

const LEGEND: { kind: ObservanceKind; label: string }[] = [
  { kind: "gurpurab", label: "Gurpurab" },
  { kind: "sangrand", label: "Sangrand" },
  { kind: "masya", label: "Masya / Puranmashi" },
  { kind: "bhagat", label: "Bhagat Sahiban" },
];

/** The list under the calendar, as last chosen. */
const IMPORTANT_ONLY_KEY = "dh:important-days-only";
const LISTS = [
  { value: "every", label: "Every day" },
  { value: "important", label: "Important days" },
] as const;

export function Calendar() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const colors = useColors();
  const held = useHeldDays();
  const today = useTodayDate();
  const [month, setMonth] = useState(monthOf(today));
  const weeks = monthGrid(month);
  const days = observancesInMonth(month);
  const nanakshahi = nanakshahiMonths(`${isoMonth(month)}-01`, `${isoMonth(month)}-31`);
  const [importantOnly = false, setImportantOnly] = useMMKVBoolean(IMPORTANT_ONLY_KEY, mmkv);
  const first = monthOf(ARCHIVE_START);
  const last = monthOf(today);
  const atFirst = month.year === first.year && month.month === first.month;
  const atLast = month.year === last.year && month.month === last.month;

  return (
    // iOS insets the list below the status bar itself (contentInsetAdjustmentBehavior);
    // Android draws edge to edge and has no such thing, so without this the title ran
    // under the status bar there.
    <View
      className="flex-1 bg-background"
      style={{ paddingTop: Platform.OS === "android" ? insets.top : 0 }}
    >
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
          {/* As tall with the Nanakshahi months as without, so the grid stays put. */}
          <View className="min-h-12 flex-1 items-center justify-center">
            <Text className="text-lg font-semibold text-foreground">{monthTitle(month)}</Text>
            {nanakshahi ? (
              <Text
                className="font-gurmukhi text-[14px] leading-5 text-muted-foreground"
                accessibilityLabel={nanakshahi.en}
              >
                {nanakshahi.pa}
              </Text>
            ) : null}
          </View>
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
                const has = date in held;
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
                      // Android leaves out a view that draws nothing, and gives it no rounding when it
                      // has to add it later: a new day's date was a square until the app restarted.
                      collapsable={false}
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

        {/* Only the Jantris SGPC still hosts are held (from March 2025): no choice before. */}
        {days.length > 0 ? (
          <Segmented
            options={LISTS}
            value={importantOnly ? "important" : "every"}
            onChange={(list) => setImportantOnly(list === "important")}
          />
        ) : null}
        {importantOnly && days.length > 0 ? (
          <ImportantDays key={isoMonth(month)} days={days} />
        ) : (
          <EveryDay month={month} />
        )}
        <Text className="text-xs text-subtle-foreground">
          From SGPC's Nanakshahi Jantri. Days in bold are already on this phone; any day up to today
          opens.
        </Text>
      </ScrollView>
    </View>
  );
}
