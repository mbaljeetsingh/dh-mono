/** The month's days from SGPC's Jantri: Gurpurabs, Sangrand, Masya, Puranmashi and the rest. */
import { ARCHIVE_START, type Observance } from "@dh/core";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useTodayDate } from "@/hooks/use-day";
import { useColors } from "@/hooks/use-theme";
import { shortDate } from "@/utils/format-date";

import { markColor } from "./mark-color";

export function ImportantDays({ days }: { days: Observance[] }) {
  const router = useRouter();
  const colors = useColors();
  const today = useTodayDate();
  // Historical days (often a dozen a month) fold behind a button, as on the website, so
  // the Gurpurabs aren't lost among them.
  const [all, setAll] = useState(false);
  const historical = days.filter((o) => o.kind === "historical").length;
  const shown = all ? days : days.filter((o) => o.kind !== "historical");
  return (
    <View className="gap-2">
      <View className="gap-px overflow-hidden rounded-xl bg-border">
        {shown.map((o) => {
          // As on the website: a day with its Hukamnama opens it; one ahead is plain.
          const open = o.date >= ARCHIVE_START && o.date <= today;
          const span =
            o.until && o.until.slice(0, 7) === o.date.slice(0, 7)
              ? `–${Number(o.until.slice(8))}`
              : "";
          return (
            <Pressable
              key={o.date + o.en}
              disabled={!open}
              accessibilityRole={open ? "link" : undefined}
              accessibilityLabel={`${shortDate(o.date)}, ${o.en}`}
              onPress={() => router.push({ pathname: "/day/[date]", params: { date: o.date } })}
              className="flex-row items-center gap-3 bg-card px-4 py-3 active:bg-muted"
              style={{ opacity: open ? 1 : 0.7 }}
            >
              <Text className="w-10 text-sm font-semibold tabular-nums text-subtle-foreground">
                {Number(o.date.slice(8))}
                {span}
              </Text>
              <View
                className="size-2 rounded-full"
                style={{ backgroundColor: markColor(o.kind, colors) ?? colors.border }}
              />
              <Text
                className="flex-1 text-base"
                style={{
                  color: o.kind === "historical" ? colors.mutedForeground : colors.foreground,
                }}
              >
                {o.en}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!all && historical > 0 ? (
        <Pressable
          onPress={() => setAll(true)}
          accessibilityRole="button"
          hitSlop={8}
          className="self-start px-1 py-1"
        >
          <Text className="text-sm font-semibold text-primary">
            Show {historical} historical {historical === 1 ? "day" : "days"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
