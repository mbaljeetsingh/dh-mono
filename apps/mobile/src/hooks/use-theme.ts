/**
 * Light, Dark, or whatever the phone says, remembered on this phone.
 *
 * Hukamnama follows the phone by default (AGENTS.md), so anything unrecognised, including
 * a first launch, reads as System.
 *
 * The choice goes to React Native's Appearance, not only to NativeWind:
 * react-native-css follows Appearance, so every class flips either way, but
 * only Appearance also moves what UIKit draws (the tab bar, sheets, the
 * status bar). The same arrangement as kp-mono's apps/mobile/src/lib/theme.ts.
 */
import { palettes, type Palette } from "@dh/tokens/colors";
import { useEffect } from "react";
import { Appearance, useColorScheme } from "react-native";
import { useMMKVString } from "react-native-mmkv";

import { parseThemeChoice, THEME_KEY, type ThemeChoice } from "@/utils/theme-choice";
import { mmkv } from "@/utils/storage";

export type { ThemeChoice };

function apply(choice: ThemeChoice) {
  Appearance.setColorScheme(choice === "system" ? "unspecified" : choice);
}

function savedChoice(): ThemeChoice {
  try {
    return parseThemeChoice(mmkv.getString(THEME_KEY));
  } catch {
    return "system";
  }
}

/*
 * The saved choice, at launch. System, or the phone's own scheme, goes in at import, so the
 * first frame is already in it. Any other waits for the native splash to go (releaseSplash
 * calls applySavedTheme): the native splash is drawn in the phone's scheme, and on iOS an
 * override would redraw it (it lives in the app's window) under the copy SplashHandoff
 * draws to match. The app under the overlay then takes it, one re-render, before the
 * overlay fades. Not for everyone: that re-render costs the badge's press its frames.
 */
const launchChoice = savedChoice();
let pending = launchChoice !== "system" && launchChoice !== Appearance.getColorScheme();
if (!pending) apply(launchChoice);

/** The choice held back at launch, if one was. */
export function applySavedTheme() {
  if (!pending) return;
  pending = false;
  apply(savedChoice());
}

export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [raw, setRaw] = useMMKVString(THEME_KEY, mmkv);
  const choice = parseThemeChoice(raw);

  useEffect(() => apply(choice), [choice]);

  return [choice, (next) => setRaw(next)];
}

/** The palette on screen now, for the props that take a colour, not a class. */
export function useColors(): Palette {
  return palettes[useColorScheme() === "dark" ? "dark" : "light"];
}
