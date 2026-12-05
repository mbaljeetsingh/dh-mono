import { Monitor, Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Appearance } from "@/lib/settings";
import { updateSettings, useSettings } from "@/lib/use-settings";

/** The same three as the app's Appearance setting, in the order the button steps through. */
const CHOICES = {
  light: { label: "Light", icon: Sun, next: "dark" },
  dark: { label: "Dark", icon: Moon, next: "system" },
  system: { label: "System", icon: Monitor, next: "light" },
} as const satisfies Record<Appearance, { label: string; icon: typeof Sun; next: Appearance }>;

/** System by default. The icon is the choice in use; a tap moves to the next. */
export function ThemeToggle() {
  const { label, icon: Icon, next } = CHOICES[useSettings().appearance];
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => updateSettings({ appearance: next })}
      aria-label={`Theme: ${label}`}
      title={`Theme: ${label}`}
    >
      <Icon />
    </Button>
  );
}
