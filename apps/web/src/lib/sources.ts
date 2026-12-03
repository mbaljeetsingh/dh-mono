/**
 * Display names for BaniDB translation source keys. Every translation shows where it came
 * from; an unknown key is shown as itself rather than hidden.
 */
const names: Record<string, string> = {
  bdb: "BaniDB",
  ms: "Manmohan Singh",
  ssk: "Sant Singh Khalsa",
  ss: "Prof. Sahib Singh",
  ft: "Faridkot Teeka",
  sn: "SikhNet",
};

export function sourceName(key: string): string {
  return names[key] ?? key;
}

/**
 * The translator to name beside a translation, or null when it's BaniDB's own: everything
 * comes through BaniDB (said once, in the page's footer), so "· BaniDB" on every line said
 * nothing. Named translators (Manmohan Singh, Prof. Sahib Singh…) are still always shown.
 */
export function translatorName(key: string): string | null {
  return key === "bdb" ? null : sourceName(key);
}
