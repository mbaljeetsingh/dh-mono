/**
 * Settings as React state. The source of truth is localStorage; every change is written
 * there and onto <html> (see settings.ts), which is what actually shows or hides things.
 * The server snapshot is the defaults, so hydration always matches the cached HTML.
 */
import { useEffect, useSyncExternalStore } from "react";

import {
  applySettings,
  BANNER_KEY,
  DEFAULT_SETTINGS,
  parseSettings,
  SETTINGS_KEY,
  type Settings,
} from "@/lib/settings";

const listeners = new Set<() => void>();
let cached: { raw: string | null; settings: Settings } | null = null;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or blocked storage: the choice lasts for this visit.
    memory.set(key, value);
  }
}

/** Fallback when localStorage refuses writes. */
const memory = new Map<string, string>();

function snapshot(): Settings {
  const raw = memory.get(SETTINGS_KEY) ?? read(SETTINGS_KEY);
  if (cached?.raw !== raw) cached = { raw, settings: parseSettings(raw) };
  return cached.settings;
}

function applyRoot() {
  applySettings(
    document.documentElement,
    memory.get(SETTINGS_KEY) ?? read(SETTINGS_KEY),
    matchMedia("(prefers-color-scheme: dark)").matches,
    (memory.get(BANNER_KEY) ?? read(BANNER_KEY)) === "off",
  );
}

function emit() {
  applyRoot();
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function updateSettings(patch: Partial<Settings>) {
  write(SETTINGS_KEY, JSON.stringify({ ...snapshot(), ...patch }));
  emit();
}

export function dismissBanner() {
  write(BANNER_KEY, "off");
  emit();
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, snapshot, () => DEFAULT_SETTINGS);
}

/**
 * Keeps <html> in step with things that change outside this tab: the system theme (for
 * "Follow system") and settings changed in another tab.
 */
export function useSettingsSync() {
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const onStorage = (e: StorageEvent) => {
      if (e.key === SETTINGS_KEY || e.key === BANNER_KEY) emit();
    };
    media.addEventListener("change", emit);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", emit);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
}
