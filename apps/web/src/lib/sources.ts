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
