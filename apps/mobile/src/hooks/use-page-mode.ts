/** Lines or Page on the Today screen, remembered like the other reading choices. */
import { useMMKVString } from "react-native-mmkv";

import { mmkv } from "@/utils/storage";

export type PageMode = "lines" | "page";

export function usePageMode(): [PageMode, (mode: PageMode) => void] {
  const [raw, setRaw] = useMMKVString("hukam:page-mode", mmkv);
  return [raw === "page" ? "page" : "lines", setRaw];
}
