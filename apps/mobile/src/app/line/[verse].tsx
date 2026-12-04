import { Stack, useLocalSearchParams } from "expo-router";

import { useDayRef, RANDOM } from "@/hooks/use-day";
import { LineSheet } from "@/screens/line-sheet";

export default function LineRoute() {
  const { verse, day: ref } = useLocalSearchParams<{ verse: string; day?: string }>();
  const day = useDayRef(ref);
  const index = Number(verse);
  if (!day?.verses[index]) return <Stack.Screen options={{ title: "Line not found" }} />;
  return <LineSheet day={day} index={index} random={ref === RANDOM} />;
}
