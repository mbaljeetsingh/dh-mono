/** The Appearance choice, kept apart from React Native so it can be tested. */
export type ThemeChoice = "light" | "dark" | "system";

export const THEME_KEY = "hukam:theme";

/** Light unless Dark or Follow phone was chosen: Hukam is light by default. */
export function parseThemeChoice(raw: string | undefined | null): ThemeChoice {
  return raw === "dark" || raw === "system" ? raw : "light";
}
