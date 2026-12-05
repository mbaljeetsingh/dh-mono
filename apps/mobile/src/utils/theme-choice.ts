/** The Appearance choice, kept apart from React Native so it can be tested. */
export type ThemeChoice = "light" | "dark" | "system";

export const THEME_KEY = "dh:theme";

/** System unless Light or Dark was chosen: Hukamnama follows the phone by default. */
export function parseThemeChoice(raw: string | undefined | null): ThemeChoice {
  return raw === "light" || raw === "dark" ? raw : "system";
}
