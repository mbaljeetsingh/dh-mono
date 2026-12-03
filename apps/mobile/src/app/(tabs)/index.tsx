import { useLocalSearchParams } from "expo-router";

import { Today } from "@/screens/today";
import { searchFromParams } from "@/utils/deep-link";

/** Also where https://hukamnama.app/ links land (+native-intent.tsx), with their `?line=` and `?t=`. */
export default function TodayRoute() {
  return <Today link={searchFromParams(useLocalSearchParams())} />;
}
