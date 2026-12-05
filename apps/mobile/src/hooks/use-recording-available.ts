/**
 * Whether SGPC has a recording up at a URL: a HEAD request, once per URL per
 * session. `undefined` while checking, then true or false. Used to disable a
 * play button for a recording that isn't there (yet), rather than letting it
 * fail when tapped. A failed check (offline) counts as available, so the
 * player can try and say what went wrong.
 */
import { useEffect, useState } from "react";
import { AppState } from "react-native";

const answered = new Map<string, boolean>();
/** One request per URL at a time, however many buttons ask (Today and an open day both may). */
const asking = new Map<string, Promise<boolean>>();

function ask(url: string): Promise<boolean> {
  let pending = asking.get(url);
  if (!pending) {
    pending = fetch(url, { method: "HEAD" })
      .then((res) => res.ok)
      .catch(() => true)
      .then((ok) => {
        // Only a definite answer is remembered; "not there yet" is asked again later.
        if (ok) answered.set(url, true);
        return ok;
      })
      .finally(() => asking.delete(url));
    asking.set(url, pending);
  }
  return pending;
}

/** `isKnown`: the day carries the recording (the poll saw it), so there's nothing to ask. */
export function useRecordingAvailable(url: string, isKnown = false): boolean | undefined {
  // Kept with the URL it answers, so another URL's answer never stands for this one.
  const [answer, setAnswer] = useState<{ url: string; ok: boolean }>();
  useEffect(() => {
    let live = true;
    let latest = 0;
    if (isKnown) return;
    const check = () => {
      if (answered.has(url)) return;
      const mine = ++latest;
      void ask(url).then((ok) => {
        if (live && mine === latest) setAnswer({ url, ok });
      });
    };
    check();
    // The Katha lands hours after the Hukamnama: a "not there yet" is asked again each time
    // the app comes back to the front, rather than standing until the screen is rebuilt.
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [url, isKnown]);
  if (isKnown) return true;
  return answered.get(url) ?? (answer?.url === url ? answer.ok : undefined);
}
