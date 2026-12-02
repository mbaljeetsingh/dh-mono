/**
 * The reading settings, read synchronously from MMKV so the first frame is
 * already set the way the person left it.
 */
import { useMemo } from "react";
import { useMMKVString } from "react-native-mmkv";

import { parseReadingSettings, READING_KEY, type ReadingSettings } from "@/utils/reading-settings";
import { mmkv } from "@/utils/storage";

export function useReadingSettings(): [ReadingSettings, (patch: Partial<ReadingSettings>) => void] {
  const [raw, setRaw] = useMMKVString(READING_KEY, mmkv);
  const settings = useMemo(() => parseReadingSettings(raw), [raw]);
  return [settings, (patch) => setRaw(JSON.stringify({ ...settings, ...patch }))];
}
