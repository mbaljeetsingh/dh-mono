import { Text } from "react-native";

/** A screen's title. The line is no shorter than the font's own (1.25 of its size), or iOS draws it too high. */
export function ScreenTitle({ children }: { children: string }) {
  return (
    <Text
      className="font-display text-[21px] leading-[28px] text-foreground"
      accessibilityRole="header"
    >
      {children}
    </Text>
  );
}
