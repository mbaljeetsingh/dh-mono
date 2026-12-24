/**
 * What this phone keeps of listening: where each unfinished Katha was left (what is kept, and
 * for how long, is @dh/core's katha-place.ts), and the newest day whose Hukamnama has been
 * listened to, after which the idle player offers the Katha that's waiting.
 */
import { dropPlace, keepPlace, parsePlaces, placeIn, type KathaPlace } from "@dh/core";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

import type { Listened } from "@/utils/player-store";
import { mmkv } from "@/utils/storage";

const PLACES_KEY = "dh:katha-places";
const HEARD_KEY = "dh:hukamnama-heard";

interface ListenedState {
  places: readonly KathaPlace[];
  /** The newest day whose Hukamnama has been listened to; "" before any. */
  heard: string;
}

const listenedStore = createStore<ListenedState>(() => ({
  places: parsePlaces(mmkv.getString(PLACES_KEY)),
  heard: mmkv.getString(HEARD_KEY) ?? "",
}));

function setPlaces(places: readonly KathaPlace[]) {
  mmkv.set(PLACES_KEY, JSON.stringify(places));
  listenedStore.setState({ places });
}

export const listened: Listened = {
  place: (date) => placeIn(listenedStore.getState().places, date),
  keep: (place) => setPlaces(keepPlace(listenedStore.getState().places, place)),
  drop: (date) => setPlaces(dropPlace(listenedStore.getState().places, date)),
  heard(date) {
    if (date <= listenedStore.getState().heard) return;
    mmkv.set(HEARD_KEY, date);
    listenedStore.setState({ heard: date });
  },
};

export function useListened<T>(selector: (state: ListenedState) => T): T {
  return useStore(listenedStore, selector);
}
