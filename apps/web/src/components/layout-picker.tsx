/**
 * Lines or Page, as two small pictures of the layout rather than a switch: a switch at the
 * top of Settings read as tabs, as if the settings under it belonged to one of them.
 * The app draws the same two (apps/mobile/src/components/layout-picker.tsx).
 */
import { Check } from "lucide-react";

import type { View } from "@/lib/settings";
import { cn } from "@/lib/utils";

const MODES: { value: View; label: string }[] = [
  { value: "lines", label: "Lines" },
  { value: "page", label: "Page" },
];

/** Widths of the drawn lines, in %: Gurbani, then its translation, line by line. */
const LINES = [
  [70, 52],
  [78, 60],
  [64, 48],
] as const;
const PAGE = [100, 94, 100, 97, 100, 60];

export function LayoutPicker({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Layout"
      className="grid grid-cols-2 gap-3"
      // The radio pattern: one Tab stop, the arrow keys move the choice.
      onKeyDown={(e) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const i = MODES.findIndex((m) => m.value === value);
        const next = MODES[(i + step + MODES.length) % MODES.length]!;
        onChange(next.value);
        e.currentTarget.querySelector<HTMLElement>(`[data-value="${next.value}"]`)?.focus();
      }}
    >
      {MODES.map((mode) => {
        const selected = mode.value === value;
        return (
          <button
            key={mode.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            data-value={mode.value}
            onClick={() => onChange(mode.value)}
            className="group flex flex-col gap-2 rounded-xl outline-none"
          >
            <span
              aria-hidden
              className={cn(
                "flex h-24 flex-col justify-center gap-1 rounded-xl border-2 bg-background px-4 transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring",
                selected
                  ? "border-primary"
                  : "border-border group-hover:border-muted-foreground/40",
              )}
            >
              {mode.value === "lines"
                ? LINES.map(([gurbani, translation], i) => (
                    <span key={i} className="flex flex-col items-center gap-0.5 py-0.5">
                      <span
                        className="h-1.5 rounded-full bg-foreground/70"
                        style={{ width: `${gurbani}%` }}
                      />
                      <span
                        className="h-1 rounded-full bg-muted-foreground/40"
                        style={{ width: `${translation}%` }}
                      />
                    </span>
                  ))
                : PAGE.map((width, i) => (
                    <span
                      key={i}
                      className="h-1.5 self-center rounded-full bg-foreground/70"
                      style={{ width: `${width}%` }}
                    />
                  ))}
            </span>
            <span className="flex items-center justify-center gap-1.5">
              <span
                aria-hidden
                className={cn(
                  "flex size-4 items-center justify-center rounded-full border",
                  selected ? "border-primary bg-primary text-primary-foreground" : "border-border",
                )}
              >
                {selected && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span
                className={cn(
                  "text-sm",
                  selected ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {mode.label}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
