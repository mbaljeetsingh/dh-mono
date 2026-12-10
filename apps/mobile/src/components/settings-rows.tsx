/**
 * The rows Settings and the first-run screens share: grouped sections, switch rows and
 * the small stepper buttons, and the labels of the reading and alert choices.
 */
import { Pressable, Text, View } from "react-native";

import { Switch } from "@/components/ui/switch";
import type { EnableResult } from "@/hooks/use-alerts";
import type { AlertMode } from "@/utils/alerts";
import type { ReadingSettings } from "@/utils/reading-settings";

export type Toggle = { key: keyof ReadingSettings; label: string; detail?: string };

export const TOGGLES: Toggle[] = [
  { key: "englishTranslation", label: "English translation" },
  { key: "punjabiTranslation", label: "Punjabi translation", detail: "Prof. Sahib Singh" },
  { key: "hindiTransliteration", label: "Hindi transliteration" },
  { key: "englishTransliteration", label: "English transliteration" },
  { key: "shabadInfo", label: "Shabad info", detail: "Ang, Raag, Guru" },
  { key: "larivaar", label: "Larivaar", detail: "Words joined, as in the Saroop" },
  { key: "visraam", label: "Visraam marks", detail: "Pause colours inside the line" },
];

export const WHEN = [
  { value: "published", label: "When published" },
  { value: "at_time", label: "At my time" },
] as const satisfies readonly { value: AlertMode; label: string }[];

/** Under "At my time": a late morning's Hukamnama comes when it's out, never yesterday's at the usual time. */
export const AT_TIME_NOTE = "If it's not out yet, it comes once it's published.";

export const PROBLEM: Record<Exclude<EnableResult, "on">, string> = {
  denied: "Notifications are off for Hukamnama. Turn them on in the phone's Settings.",
  "no-token":
    // A simulator or a build without the push capability (iOS: "no valid aps-environment")
    // lands here too, so the message doesn't blame the connection alone.
    "This phone couldn't get a push address. On a simulator or a local build that's expected; on an installed app, check the connection, then close and reopen the app and try again.",
};

export function Row({
  label,
  detail,
  checked,
  onChange,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      className="min-h-12 flex-row items-center gap-3 border-b border-border px-4 py-2.5 active:bg-muted"
    >
      <View className="flex-1">
        <Text className="text-base text-foreground">{label}</Text>
        {detail ? <Text className="text-xs text-subtle-foreground">{detail}</Text> : null}
      </View>
      <Switch checked={checked} onCheckedChange={onChange} />
    </Pressable>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="px-2 text-xs font-semibold uppercase tracking-wider text-subtle-foreground">
        {title}
      </Text>
      <View className="overflow-hidden rounded-xl bg-card">{children}</View>
    </View>
  );
}

export function SizeButton({
  label,
  glyph,
  disabled,
  onPress,
}: {
  label: string;
  glyph: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={`h-9 w-11 items-center justify-center rounded-lg bg-muted active:bg-accent ${disabled ? "opacity-40" : ""}`}
    >
      <Text className="text-sm font-semibold text-foreground">{glyph}</Text>
    </Pressable>
  );
}
