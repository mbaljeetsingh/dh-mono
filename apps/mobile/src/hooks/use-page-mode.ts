/** Lines or Page wherever a shabad is shown, remembered like the other reading choices. */
import { useMMKVString } from "react-native-mmkv";

import { mmkv } from "@/utils/storage";

export type PageMode = "lines" | "page";

export function usePageMode(): [PageMode, (mode: PageMode) => void] {
  const [raw, setRaw] = useMMKVString("dh:page-mode", mmkv);
  return [raw === "page" ? "page" : "lines", setRaw];
}

export const PAGE_MODES = [
  { value: "lines", label: "Lines" },
  { value: "page", label: "Page" },
] as const satisfies readonly { value: PageMode; label: string }[];
