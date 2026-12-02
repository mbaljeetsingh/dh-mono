/** A small row of mutually exclusive choices: Lines/Page, Light/Dark/Follow phone. */
import { Pressable, Text, View } from "react-native";

import { cn } from "@/utils/cn";

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <View
      className={cn("flex-row rounded-lg bg-muted p-0.5", className)}
      accessibilityRole="tablist"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            className={cn(
              // The selected shadow sets CSS variables; without this hint react-native-css
              // remounts the segment each time it changes.
              "will-change-variable flex-1 items-center justify-center rounded-md px-3 py-1.5",
              selected && "bg-background shadow-sm shadow-black/10",
            )}
          >
            <Text
              className={cn(
                "text-sm",
                selected ? "font-semibold text-foreground" : "text-muted-foreground",
              )}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
