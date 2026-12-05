import { describe, expect, it } from "vite-plus/test";

import {
  applySettings,
  DEFAULT_SETTINGS,
  parseSettings,
  settingsScript,
  TEXT_SIZES,
} from "./settings.ts";

function fakeRoot() {
  const classes = new Set<string>();
  const style = new Map<string, string>();
  return {
    dataset: {} as Record<string, string>,
    style: { setProperty: (k: string, v: string) => style.set(k, v) },
    classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) },
    classes,
    styles: style,
  };
}

describe("parseSettings", () => {
  it("defaults to System, Lines, English and Punjabi", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("not json")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps good values and drops bad ones", () => {
    const s = parseSettings(
      JSON.stringify({
        view: "page",
        larivaar: true,
        textSize: 9,
        appearance: "neon",
        english: "no",
      }),
    );
    expect(s.view).toBe("page");
    expect(s.larivaar).toBe(true);
    expect(s.textSize).toBe(1);
    expect(s.appearance).toBe("system");
    expect(s.english).toBe(true);
  });
});

describe("applySettings", () => {
  it("writes the defaults as nothing hidden but the transliterations", () => {
    const root = fakeRoot();
    applySettings(root as unknown as HTMLElement, null, true);
    expect(root.dataset).toEqual({
      hide: "tr-hi tr-en",
      view: "lines",
      larivaar: "off",
      visraam: "on",
    });
    // System by default: dark when the system is.
    expect(root.classes.has("dark")).toBe(true);
    applySettings(root as unknown as HTMLElement, null, false);
    expect(root.classes.has("dark")).toBe(false);
  });

  it("follows the system unless Light or Dark was chosen", () => {
    const root = fakeRoot();
    applySettings(root as unknown as HTMLElement, '{"appearance":"light"}', true);
    expect(root.classes.has("dark")).toBe(false);
    applySettings(root as unknown as HTMLElement, '{"appearance":"dark"}', false);
    expect(root.classes.has("dark")).toBe(true);
    applySettings(root as unknown as HTMLElement, '{"appearance":"system"}', true);
    expect(root.classes.has("dark")).toBe(true);
    applySettings(root as unknown as HTMLElement, '{"appearance":"system"}', false);
    expect(root.classes.has("dark")).toBe(false);
  });

  it("uses the same text sizes as the settings panel", () => {
    TEXT_SIZES.forEach((size, i) => {
      const root = fakeRoot();
      applySettings(root as unknown as HTMLElement, JSON.stringify({ textSize: i }), false);
      expect(root.styles.get("--gurbani-scale")).toBe(String(size.scale));
    });
  });

  it("agrees with the head script on every kind of input", () => {
    const inputs = [
      null,
      "garbage",
      "[]",
      "{}",
      JSON.stringify({ view: "page", english: false, punjabi: false, larivaar: true }),
      JSON.stringify({ hindiTranslit: true, englishTranslit: true, shabadInfo: false }),
      JSON.stringify({ visraam: false, textSize: 3, appearance: "system" }),
      JSON.stringify({ textSize: 7, appearance: "dark", view: "grid" }),
      JSON.stringify({ textSize: 0, english: "yes" }),
    ];
    for (const raw of inputs) {
      for (const prefersDark of [true, false]) {
        const a = fakeRoot();
        const b = fakeRoot();
        applySettings(a as unknown as HTMLElement, raw, prefersDark);
        // oxlint-disable-next-line typescript/no-implied-eval -- evaluating the exact string we ship in <head>
        new Function("document", "localStorage", "matchMedia", settingsScript)(
          { documentElement: b },
          { getItem: (k: string) => (k === "dh:settings" ? raw : null) },
          () => ({ matches: prefersDark }),
        );
        expect(b.dataset, String(raw)).toEqual(a.dataset);
        expect([...b.classes]).toEqual([...a.classes]);
        expect(b.styles).toEqual(a.styles);
      }
    }
  });

  it("runs standalone as the head script", () => {
    const root = fakeRoot();
    const storage: Record<string, string> = {
      "dh:settings": JSON.stringify({ view: "page", english: false, appearance: "dark" }),
    };
    // oxlint-disable-next-line typescript/no-implied-eval -- evaluating the exact string we ship in <head>
    new Function("document", "localStorage", "matchMedia", settingsScript)(
      { documentElement: root },
      { getItem: (k: string) => storage[k] ?? null },
      () => ({ matches: false }),
    );
    expect(root.dataset.view).toBe("page");
    expect(root.dataset.hide).toBe("en tr-hi tr-en");
    expect(root.classes.has("dark")).toBe(true);
  });
});
