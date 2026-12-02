/**
 * Light, Dark, or whatever the phone says, remembered on this phone.
 *
 * Daily Hukamnama is light by default (AGENTS.md), so anything unrecognised, including
 * a first launch, reads as Light rather than following the phone.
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

// At import, synchronously, so the first frame is already in the chosen palette.
try {
  apply(parseThemeChoice(mmkv.getString(THEME_KEY)));
} catch {
  apply("light");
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
