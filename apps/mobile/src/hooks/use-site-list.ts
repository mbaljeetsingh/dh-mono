/**
 * A list the site keeps (a month's days, the other days of a Hukamnama): what this phone was
 * given last time at once, offline too, then what the site has now.
 *
 * Asked for each time its screen comes to the front: every tab is mounted when the app
 * starts, so a list asked for only then stayed empty all day on a phone that was offline.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useMMKVString } from "react-native-mmkv";

import { mmkv } from "@/utils/storage";

import { apiOrigin } from "./use-day";

export function useSiteList<T>(
  /** After `/api/`: `months/2026-12`. */
  path: string,
  shape: { parse(json: unknown): T[] },
): { list: readonly T[]; loading: boolean } {
  const key = `dh:${path}`;
  const [kept] = useMMKVString(key, mmkv);
  const [asked, setAsked] = useState<string | null>(null);
  const ask = useCallback(() => {
    let live = true;
    void (async () => {
      try {
        const res = await fetch(`${apiOrigin()}/api/${path}`);
        if (res.ok) mmkv.set(key, JSON.stringify(shape.parse(await res.json())));
      } catch {
        // Offline, or the site can't answer: what was kept stays.
      }
      if (live) setAsked(path);
    })();
    return () => {
      live = false;
    };
  }, [path, key, shape]);
  useFocusEffect(ask);
  const list = useMemo(() => {
    try {
      return kept ? shape.parse(JSON.parse(kept)) : [];
    } catch {
      return [];
    }
  }, [kept, shape]);
  return { list, loading: kept === undefined && asked !== path };
}
