/** The Appearance choice, kept apart from React Native so it can be tested. */
export type ThemeChoice = "light" | "dark" | "system";

export const THEME_KEY = "dh:theme";

/** Light unless Dark or Follow phone was chosen: Daily Hukamnama is light by default. */
export function parseThemeChoice(raw: string | undefined | null): ThemeChoice {
  return raw === "dark" || raw === "system" ? raw : "light";
}
