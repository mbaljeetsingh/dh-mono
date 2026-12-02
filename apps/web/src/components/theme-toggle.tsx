import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";

export const THEME_KEY = "hukam:theme";

/**
 * Runs in <head> before first paint so a dark-mode reader never sees a white flash. The
 * choice lives in localStorage rather than a cookie: a cookie would make every request
 * bypass the edge cache.
 */
export const themeScript = `try{if(localStorage.getItem(${JSON.stringify(THEME_KEY)})==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

/** Light by default; dark is this one switch. */
export function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {
      // Private mode or blocked storage: the switch still works for this visit.
    }
  }
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label="Switch light or dark">
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  );
}
