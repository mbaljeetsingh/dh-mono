import type { ObservanceKind } from "@dh/core";
import type { Palette } from "@dh/tokens/colors";

/** The same colours as the website's calendar. Historical days get no dot on the grid. */
export function markColor(kind: ObservanceKind, c: Palette): string | null {
  if (kind === "gurpurab") return c.primary;
  if (kind === "sangrand") return c.highlight;
  if (kind === "masya" || kind === "puranmashi") return c.mutedForeground;
  if (kind === "bhagat") return c.success;
  return null;
}
