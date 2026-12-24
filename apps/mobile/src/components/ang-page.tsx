/**
 * The shabad's page: no border, just the Gurbani on the background. Frames
 * belong to share images only (AGENTS.md); the web page is drawn the same way.
 */
import { toGurmukhiDigits, type Day } from "@dh/core";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { useColors } from "@/hooks/use-theme";

/** Hex alpha suffix for the short rule under the heading: the highlight gold, softened. */
const FINE = "6B"; // 42%

export function AngPage({ children }: { children: ReactNode }) {
  return <View className="gap-3 pb-5 pt-2">{children}</View>;
}

/** Ang and Raag centred at the top, in Gurmukhi numerals, and the Guru beneath. */
export function AngMeta({ shabad }: { shabad: Day["shabad"] }) {
  const colors = useColors();
  return (
    <View className="items-center gap-1">
      <Text className="font-gurmukhi text-sm text-muted-foreground" accessibilityLanguage="pa">
        ਅੰਗ {toGurmukhiDigits(shabad.ang)} · {shabad.raag.gurmukhi}
      </Text>
      {shabad.writer.gurmukhi ? (
        <Text className="font-gurmukhi text-sm text-muted-foreground" accessibilityLanguage="pa">
          {shabad.writer.gurmukhi}
        </Text>
      ) : (
        <Text className="text-xs text-muted-foreground">{shabad.writer.english}</Text>
      )}
      <View
        className="mt-1 w-1/3"
        style={{ borderTopWidth: 1, borderColor: colors.highlight + FINE }}
      />
    </View>
  );
}
