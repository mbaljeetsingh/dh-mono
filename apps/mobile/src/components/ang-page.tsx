/**
 * The page the Hukamnama sits on, after a printed Saroop without copying it:
 * a firm outer rule and a fine inner one, square corners, no ornament.
 */
import { toGurmukhiDigits, type Day } from "@dh/core";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { useColors } from "@/hooks/use-theme";

/** Hex alpha suffixes: the rules are the highlight gold, softened (blueprint `.ang`). */
const FIRM = "C7"; // 78%
const FINE = "6B"; // 42%

export function AngPage({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <View
      className="bg-background"
      style={{
        borderWidth: 1.5,
        borderColor: colors.highlight + FIRM,
        borderRadius: 2,
        padding: 3,
      }}
    >
      <View
        className="gap-3 px-4 pb-5 pt-4"
        style={{ borderWidth: 1, borderColor: colors.highlight + FINE }}
      >
        {children}
      </View>
    </View>
  );
}

/** Ang and Raag centred at the top, in Gurmukhi numerals, and the Guru beneath. */
export function AngMeta({ shabad }: { shabad: Day["shabad"] }) {
  const colors = useColors();
  return (
    <View className="items-center gap-1">
      <Text className="font-gurmukhi text-sm text-muted-foreground">
        ਅੰਗ {toGurmukhiDigits(shabad.ang)} · {shabad.raag.gurmukhi}
      </Text>
      {shabad.writer.gurmukhi ? (
        <Text className="font-gurmukhi text-sm text-muted-foreground">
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
