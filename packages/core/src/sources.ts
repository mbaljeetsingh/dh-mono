/**
 * Who wrote each translation, by BaniDB source key. Sources are always named (AGENTS.md):
 * every translation on screen carries one of these. The share card keeps its own table,
 * with Punjabi names, for the credit it prints.
 */
const SOURCES: Record<string, string> = {
  bdb: "BaniDB",
  ss: "Prof. Sahib Singh",
  ft: "Faridkot Teeka",
  ms: "Manmohan Singh",
  ssk: "Sant Singh Khalsa",
  sn: "SikhNet",
};

/** The source's name, or its key when BaniDB adds one we have not named yet. */
export function sourceName(key: string): string {
  return SOURCES[key] ?? key;
}

/**
 * The one credit line, the same on the website and in the app: who the Hukamnama and its
 * recordings come from, and who the text and translations come from. Each translation's
 * own translator is named beside it as well.
 */
export const CREDIT =
  "Hukamnama and recordings from SGPC, Sri Darbar Sahib · Gurbani and translations from BaniDB";
