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

import { confirmUnsave } from "./use-downloads";

/** What's saved now, read afresh: an un-save confirmed in a dialog acts on the list as it is then. */
const current = () => parseSaved(mmkv.getString(SAVED_KEY));

export function useSaved() {
  const [raw, setRaw] = useMMKVString(SAVED_KEY, mmkv);
  const items = useMemo(() => parseSaved(raw), [raw]);
  const write = (next: SavedItem[]) => setRaw(JSON.stringify(next));

  return {
    items,
    isDaySaved: (day: Day, random = false) => isSaved(items, dayKey(day, random)),
    isLineSaved: (day: Day, verse: number) => isSaved(items, lineKey(day, verse)),
    /** Un-saving a day with recordings on the phone asks first, and deletes them. */
    toggleDay: (day: Day, random = false) => {
      const flip = () => write(toggleDay(current(), day, new Date(), random));
      if (random || !isSaved(items, dayKey(day, random))) return flip();
      confirmUnsave(day.date, flip);
    },
    toggleLine: (day: Day, verse: number, random = false) =>
      write(toggleLine(items, day, verse, new Date(), random)),
    setNote: (key: string, note: string) => write(setNote(items, key, note)),
    remove: (key: string) => {
      const item = items.find((i) => i.key === key);
      const drop = () => write(current().filter((i) => i.key !== key));
      if (item?.kind !== "day") return drop();
      confirmUnsave(item.date, drop);
    },
  };
}
