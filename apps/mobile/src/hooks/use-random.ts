/**
 * The random shabad on screen, kept outside the tab so the line sheet can read the
 * same shabad, and so it stays put while switching tabs.
 */
import { amritsarDate, type BaniDbHukamnama, type Day } from "@dh/core";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

import { RANDOM_URL, randomDay } from "@/utils/random-shabad";

interface RandomState {
  day: Day | null;
  loading: boolean;
  error: string | null;
  take(): Promise<void>;
}

const randomStore = createStore<RandomState>()((set, get) => ({
  day: null,
  loading: false,
  error: null,
  async take() {
    if (get().loading) return;
    set({ loading: true, error: null });
    try {
      const res = await fetch(RANDOM_URL);
      if (!res.ok) throw new Error(`BaniDB answered ${res.status}`);
      const random = (await res.json()) as BaniDbHukamnama["shabads"][number];
      set({ day: randomDay(random, amritsarDate(new Date())), loading: false });
    } catch {
      set({ loading: false, error: "Couldn't reach BaniDB. Check the connection and try again." });
    }
  },
}));

export function useRandom<T>(selector: (s: RandomState) => T): T {
  return useStore(randomStore, selector);
}

export const takeRandom = () => randomStore.getState().take();
