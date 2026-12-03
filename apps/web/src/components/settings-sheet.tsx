import { Settings2, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DEFAULT_SETTINGS, type Settings, TEXT_SIZES, type View } from "@/lib/settings";
import { updateSettings, useSettings } from "@/lib/use-settings";

/** The old app's six toggles, with its names and in its order. */
const READING: { key: keyof Settings; label: string; hint?: string }[] = [
  { key: "english", label: "English translation" },
  { key: "punjabi", label: "Punjabi translation", hint: "Prof. Sahib Singh" },
  { key: "hindiTranslit", label: "Hindi transliteration" },
  { key: "englishTranslit", label: "English transliteration" },
  { key: "shabadInfo", label: "Shabad info", hint: "Ang, Raag, Guru" },
  { key: "larivaar", label: "Larivaar" },
];

/**
 * What "Reset" puts back: everything in this sheet. The theme (its own switch in the
 * header) and the layout, a choice of its own, are left as they are.
 */
const RESET_KEYS = [...READING.map((r) => r.key), "visraam", "textSize"] as const;

function readingIsDefault(s: Settings): boolean {
  return RESET_KEYS.every((k) => s[k] === DEFAULT_SETTINGS[k]);
}

function resetReading() {
  updateSettings(Object.fromEntries(RESET_KEYS.map((k) => [k, DEFAULT_SETTINGS[k]])));
}

export function SettingsSheet() {
  const s = useSettings();
  return (
    <Sheet>
      <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Settings" />}>
        <Settings2 />
      </SheetTrigger>
      <SheetContent side="right" closeLabel="Close settings">
        <SheetHeader className="flex-row items-center justify-between">
          <SheetTitle>Settings</SheetTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={resetReading}
            disabled={readingIsDefault(s)}
            className="-my-1 text-muted-foreground"
          >
            <RotateCcw /> Reset
          </Button>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          <Group title="Layout">
            <ToggleGroup
              aria-label="Layout"
              variant="outline"
              size="sm"
              spacing={0}
              value={[s.view]}
              onValueChange={(v) => {
                const view = v[0] as View | undefined;
                if (view) updateSettings({ view });
              }}
              className="w-full"
            >
              <ToggleGroupItem value="lines" className="flex-1">
                Lines
              </ToggleGroupItem>
              <ToggleGroupItem value="page" className="flex-1">
                Page
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">
              Lines: each line with its translation. Page: the shabad as it sits on the Ang.
            </p>
          </Group>

          <Group title="Reading">
            {READING.map((r) => (
              <Toggle
                key={r.key}
                label={r.label}
                hint={r.hint}
                checked={s[r.key] as boolean}
                onChange={(v) => updateSettings({ [r.key]: v })}
              />
            ))}
            <Toggle
              label="Visraam marks"
              hint="Amber for the main pause, green for the shorter"
              checked={s.visraam}
              onChange={(v) => updateSettings({ visraam: v })}
            />
          </Group>

          <Group title="Text size">
            <ToggleGroup
              aria-label="Text size"
              variant="outline"
              size="sm"
              spacing={0}
              value={[String(s.textSize)]}
              onValueChange={(v) =>
                v[0] !== undefined && updateSettings({ textSize: Number(v[0]) })
              }
              className="w-full"
            >
              {TEXT_SIZES.map((size, i) => (
                <ToggleGroupItem
                  key={size.label}
                  value={String(i)}
                  aria-label={size.label}
                  className="flex-1"
                >
                  <span style={{ fontSize: `${size.scale * 0.95}rem` }}>A</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Group>

          <p className="text-xs text-subtle-foreground">
            Kept on this device only. Gurbani, translations and transliterations from BaniDB.
          </p>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span className="flex flex-col">
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="text-xs text-subtle-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
