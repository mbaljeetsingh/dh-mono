/**
 * Where each unfinished Katha was left, in this browser only. What is kept, and for how long,
 * is @dh/core's katha-place.ts, the app's too.
 */
import { dropPlace, keepPlace, type KathaPlace, parsePlaces, placeIn } from "@dh/core";
import { useSyncExternalStore } from "react";

const KEY = "dh:katha-places";
const listeners = new Set<() => void>();
let cached: { raw: string | null; places: KathaPlace[] } | null = null;

/** Read from storage each time: another tab may have kept a place since. */
function read(): KathaPlace[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Blocked storage: no places.
  }
  if (cached?.raw !== raw) cached = { raw, places: parsePlaces(raw) };
  return cached.places;
}

function write(places: KathaPlace[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(places));
  } catch {
    return;
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `lastModified` is the file's now: a place in an earlier upload of it is no place. */
export function kathaPlace(date: string, lastModified: string | null): KathaPlace | null {
  return placeIn(read(), date, lastModified);
}

export function keepKathaPlace(place: KathaPlace) {
  write(keepPlace(read(), place));
}

export function dropKathaPlace(date: string) {
  write(dropPlace(read(), date));
}

/** None on the server and until hydration: the page is cached, the same for every reader. */
export function useKathaPlace(date: string, lastModified: string | null): KathaPlace | null {
  return useSyncExternalStore(
    subscribe,
    () => kathaPlace(date, lastModified),
    () => null,
  );
}
