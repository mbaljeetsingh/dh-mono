/**
 * Whether SGPC has a recording up at a URL: a HEAD request, once per URL per
 * session. `undefined` while checking, then true or false. Used to disable a
 * play button for a recording that isn't there (yet), rather than letting it
 * fail when tapped. A failed check (offline) counts as available, so the
 * player can try and say what went wrong.
 */
import { useEffect, useState } from "react";

const known = new Map<string, boolean>();

export function useRecordingAvailable(url: string): boolean | undefined {
  const [available, setAvailable] = useState(() => known.get(url));
  useEffect(() => {
    if (known.has(url)) return setAvailable(known.get(url));
    let live = true;
    void fetch(url, { method: "HEAD" })
      .then((res) => res.ok)
      .catch(() => true)
      .then((ok) => {
        // Only a definite answer is remembered; "not there yet" is asked again later.
        if (ok) known.set(url, true);
        if (live) setAvailable(ok);
      });
    return () => {
      live = false;
    };
  }, [url]);
  return available;
}
