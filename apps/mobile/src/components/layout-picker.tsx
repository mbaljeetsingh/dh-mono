/**
 * Lines or Page, as two small pictures of the layout rather than a switch: a switch at the
 * top of Settings read as tabs, as if the settings under it belonged to one of them.
 * The website draws the same two (apps/web/src/components/layout-picker.tsx).
 */
import { Check } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";

import { PAGE_MODES, type PageMode } from "@/hooks/use-page-mode";
import { useColors } from "@/hooks/use-theme";
import { cn } from "@/utils/cn";

/** Widths of the drawn lines, in %: Gurbani, then its translation, line by line. */
const LINES = [
  [70, 52],
  [78, 60],
  [64, 48],
] as const;
const PAGE = [100, 94, 100, 97, 100, 60];

export function LayoutPicker({
  value,
  onChange,
}: {
  value: PageMode;
  onChange: (mode: PageMode) => void;
}) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Layout" className="flex-row gap-3">
      {PAGE_MODES.map((mode) => {
        const selected = mode.value === value;
        return (
          <Pressable
            key={mode.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={mode.label}
            onPress={() => onChange(mode.value)}
            className="flex-1 gap-2"
          >
            <View
              className={cn(
                "h-24 justify-center gap-1 rounded-xl border-2 bg-background px-4",
                selected ? "border-primary" : "border-border",
              )}
            >
              {mode.value === "lines"
                ? LINES.map(([gurbani, translation], i) => (
                    <View key={i} className="items-center gap-0.5 py-0.5">
                      <View
                        className="h-1.5 rounded-full bg-foreground/70"
                        style={{ width: `${gurbani}%` }}
                      />
                      <View
                        className="h-1 rounded-full bg-muted-foreground/40"
                        style={{ width: `${translation}%` }}
                      />
                    </View>
                  ))
                : PAGE.map((width, i) => (
                    <View
                      key={i}
                      className="h-1.5 self-center rounded-full bg-foreground/70"
                      style={{ width: `${width}%` }}
                    />
                  ))}
            </View>
            <View className="flex-row items-center justify-center gap-1.5">
              <View
                className={cn(
                  "size-4 items-center justify-center rounded-full border",
                  selected ? "border-primary bg-primary" : "border-border",
                )}
              >
                {selected ? (
                  <Check size={11} strokeWidth={3} color={colors.primaryForeground} />
                ) : null}
              </View>
              <Text
                className={cn(
                  "text-sm",
                  selected ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {mode.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
