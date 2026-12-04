/** Saved Hukamnamas and lines, read synchronously from MMKV like the settings. */
import type { Day } from "@dh/core";
import { useMemo } from "react";
import { useMMKVString } from "react-native-mmkv";

import {
  dayKey,
  isSaved,
  lineKey,
  parseSaved,
  SAVED_KEY,
  setNote,
  toggleDay,
  toggleLine,
  type SavedItem,
} from "@/utils/saved";
import { mmkv } from "@/utils/storage";

export function useSaved() {
  const [raw, setRaw] = useMMKVString(SAVED_KEY, mmkv);
  const items = useMemo(() => parseSaved(raw), [raw]);
  const write = (next: SavedItem[]) => setRaw(JSON.stringify(next));

  return {
    items,
    isDaySaved: (day: Day, random = false) => isSaved(items, dayKey(day, random)),
    isLineSaved: (day: Day, verse: number) => isSaved(items, lineKey(day, verse)),
    toggleDay: (day: Day, random = false) => write(toggleDay(items, day, new Date(), random)),
    toggleLine: (day: Day, verse: number, random = false) =>
      write(toggleLine(items, day, verse, new Date(), random)),
    setNote: (key: string, note: string) => write(setNote(items, key, note)),
    remove: (key: string) => write(items.filter((i) => i.key !== key)),
  };
}
