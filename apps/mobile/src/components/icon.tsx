/**
 * A system glyph: an SF Symbol on iOS, a Material Symbol on Android, as the
 * native tabs already use. No icon font to bundle, and each platform draws
 * its own.
 */
import { SymbolView, type SFSymbol } from "expo-symbols";
import type { ComponentProps } from "react";

type AndroidName = Extract<
  ComponentProps<typeof SymbolView>["name"],
  { android?: unknown }
>["android"];

export function Icon({
  sf,
  md,
  size = 22,
  color,
}: {
  sf: SFSymbol;
  md: string;
  size?: number;
  color: string;
}) {
  return (
    <SymbolView
      name={{ ios: sf, android: md as AndroidName }}
      size={size}
      tintColor={color}
      resizeMode="scaleAspectFit"
    />
  );
}
