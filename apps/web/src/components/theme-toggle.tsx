import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { updateSettings } from "@/lib/use-settings";

/**
 * Light by default; dark is this one switch. It flips whatever is showing now (so from
 * "Follow system" it pins the opposite of the system); Settings has all three choices.
 */
export function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.contains("dark");
    updateSettings({ appearance: dark ? "light" : "dark" });
  }
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label="Switch light or dark">
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  );
}
