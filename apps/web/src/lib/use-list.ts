import { useEffect, useState } from "react";

/**
 * A list from one of our endpoints, fetched in the browser: pages are cached for everyone and
 * never wait on it. Null until it answers; empty if it can't be reached.
 */
export function useList<T>(url: string): readonly T[] | null {
  const [got, setGot] = useState<{ url: string; list: readonly T[] } | null>(null);
  useEffect(() => {
    let live = true;
    void fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<T[]>) : []))
      .catch(() => [])
      .then((list) => live && setGot({ url, list }));
    return () => {
      live = false;
    };
  }, [url]);
  return got?.url === url ? got.list : null;
}
