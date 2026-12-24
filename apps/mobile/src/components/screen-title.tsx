import { Text } from "react-native";

/**
 * A screen's title. iOS draws Mukta Mahee too high in a line shorter than the font's own (1.66
 * of its size: room for Gurmukhi's marks), so the line is that tall, and the margins give the
 * extra back. Its letters are small for their size: 24px here looks like 21px of the system font.
 */
export function ScreenTitle({ children }: { children: string }) {
  return (
    <Text
      className="-my-[6px] font-display text-[24px] leading-[40px] text-foreground"
      accessibilityRole="header"
    >
      {children}
    </Text>
  );
}
