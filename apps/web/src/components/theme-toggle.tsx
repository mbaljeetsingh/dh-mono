import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { updateSettings } from "@/lib/use-settings";

/**
 * Light by default; dark is this one switch, the only place appearance is set. It flips
 * whatever is showing now (an older "Follow system" choice becomes the opposite of the
 * system).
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
