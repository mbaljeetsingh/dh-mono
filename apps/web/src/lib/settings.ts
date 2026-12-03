/**
 * Reading preferences, kept in localStorage and applied as attributes on <html>.
 *
 * Never a cookie: a cookie makes every request skip Void's edge cache. So the server
 * renders one page for everyone, with every view and every translation in it, and CSS
 * keyed on these attributes shows the reader's choice. A script in <head> sets them
 * before first paint, so a reader who chose Page view, dark, or no Punjabi never sees
 * the default flash first.
 */

export const SETTINGS_KEY = "dh:settings";
export const BANNER_KEY = "dh:app-banner";

export type View = "lines" | "page";
export type Appearance = "light" | "dark" | "system";

export type Settings = {
  view: View;
  /** The old app's six toggles, in its order and with its names. */
  english: boolean;
  punjabi: boolean;
  hindiTranslit: boolean;
  englishTranslit: boolean;
  shabadInfo: boolean;
  larivaar: boolean;
  visraam: boolean;
  /** Index into TEXT_SIZES. */
  textSize: number;
  appearance: Appearance;
};

export const TEXT_SIZES = [
  { label: "Small", scale: 0.875 },
  { label: "Medium", scale: 1 },
  { label: "Large", scale: 1.15 },
  { label: "Extra large", scale: 1.3 },
] as const;

export const DEFAULT_SETTINGS: Settings = {
  view: "lines",
  english: true,
  punjabi: true,
  hindiTranslit: false,
  englishTranslit: false,
  shabadInfo: true,
  larivaar: false,
  visraam: true,
  textSize: 1,
  appearance: "light",
};

/** Stored JSON to settings. Anything missing or malformed falls back to its default. */
export function parseSettings(raw: string | null): Settings {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") stored = parsed as Record<string, unknown>;
  } catch {
    // Corrupt storage reads as defaults.
  }
  const out = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const value = stored[key];
    if (typeof value === typeof DEFAULT_SETTINGS[key])
      (out as Record<string, unknown>)[key] = value;
  }
  if (out.view !== "lines" && out.view !== "page") out.view = DEFAULT_SETTINGS.view;
  if (!["light", "dark", "system"].includes(out.appearance)) out.appearance = "light";
  if (!Number.isInteger(out.textSize) || !TEXT_SIZES[out.textSize]) out.textSize = 1;
  return out;
}

/** Write settings onto the root element. React calls this on every change. */
export function applySettings(
  root: HTMLElement,
  raw: string | null,
  prefersDark: boolean,
  bannerOff: boolean,
): void {
  const s = parseSettings(raw);
  const hide: string[] = [];
  if (!s.english) hide.push("en");
  if (!s.punjabi) hide.push("pa");
  if (!s.hindiTranslit) hide.push("tr-hi");
  if (!s.englishTranslit) hide.push("tr-en");
  if (!s.shabadInfo) hide.push("info");
  root.dataset.hide = hide.join(" ");
  root.dataset.view = s.view;
  root.dataset.larivaar = s.larivaar ? "on" : "off";
  root.dataset.visraam = s.visraam ? "on" : "off";
  root.style.setProperty("--gurbani-scale", String(TEXT_SIZES[s.textSize]!.scale));
  root.classList.toggle(
    "dark",
    s.appearance === "dark" || (s.appearance === "system" && prefersDark),
  );
  root.dataset.banner = bannerOff ? "off" : "on";
}

/**
 * `applySettings` as plain ES5 for <head>, where it runs before first paint. Written out
 * rather than generated with `toString()`, which the server and client builds compile
 * differently (a hydration mismatch). settings.test.ts checks the two agree.
 */
export const settingsScript = `try{(function(r,raw,dark,bannerOff){var s={};try{s=JSON.parse(raw||"{}")||{}}catch(e){}if(typeof s!=="object")s={};function o(k,f){return typeof s[k]==="boolean"?s[k]:f}var h=[];if(!o("english",true))h.push("en");if(!o("punjabi",true))h.push("pa");if(!o("hindiTranslit",false))h.push("tr-hi");if(!o("englishTranslit",false))h.push("tr-en");if(!o("shabadInfo",true))h.push("info");r.dataset.hide=h.join(" ");r.dataset.view=s.view==="page"?"page":"lines";r.dataset.larivaar=o("larivaar",false)?"on":"off";r.dataset.visraam=o("visraam",true)?"on":"off";var z=${JSON.stringify(TEXT_SIZES.map((t) => t.scale))}[s.textSize];r.style.setProperty("--gurbani-scale",String(typeof s.textSize==="number"&&z?z:1));r.classList.toggle("dark",s.appearance==="dark"||(s.appearance==="system"&&dark));r.dataset.banner=bannerOff?"off":"on"})(document.documentElement,localStorage.getItem(${JSON.stringify(SETTINGS_KEY)}),matchMedia("(prefers-color-scheme: dark)").matches,localStorage.getItem(${JSON.stringify(BANNER_KEY)})==="off")}catch(e){}`;
