/**
 * The Vaak on screen, kept outside the tab so the line sheet can read the
 * same shabad, and so it stays put while switching tabs.
 */
import type { BaniDbHukamnama, Day } from "@dh/core";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

import { amritsarDate, RANDOM_URL, vaakDay } from "@/utils/vaak";

interface VaakState {
  day: Day | null;
  loading: boolean;
  error: string | null;
  take(): Promise<void>;
}

const vaakStore = createStore<VaakState>()((set, get) => ({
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
      set({ day: vaakDay(random, amritsarDate(new Date())), loading: false });
    } catch {
      set({ loading: false, error: "Couldn't reach BaniDB. Check the connection and try again." });
    }
  },
}));

export function useVaak<T>(selector: (s: VaakState) => T): T {
  return useStore(vaakStore, selector);
}

export const takeVaak = () => vaakStore.getState().take();
