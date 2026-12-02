import { Stack, useLocalSearchParams } from "expo-router";

import { useDay } from "@/hooks/use-day";
import { LineSheet } from "@/screens/line-sheet";

export default function LineRoute() {
  const { verse } = useLocalSearchParams<{ verse: string }>();
  const day = useDay();
  const line = day.verses[Number(verse)];
  if (!line) return <Stack.Screen options={{ title: "Line not found" }} />;
  return <LineSheet verse={line} />;
}
