import { Stack, useLocalSearchParams } from "expo-router";

import { useDayRef, RANDOM } from "@/hooks/use-day";
import { LineSheet } from "@/screens/line-sheet";
import { lineIndex } from "@/utils/saved";

export default function LineRoute() {
  // `saved`: the key of the saved line it was opened from.
  const {
    verse,
    day: ref,
    saved,
  } = useLocalSearchParams<{ verse: string; day?: string; saved?: string }>();
  const day = useDayRef(ref);
  const index = day ? lineIndex(day, saved, Number(verse)) : Number(verse);
  if (!day?.verses[index]) return <Stack.Screen options={{ title: "Line not found" }} />;
  return <LineSheet day={day} index={index} random={ref === RANDOM} />;
}
