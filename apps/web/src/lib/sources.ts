import { sourceName } from "@dh/core";

/**
 * The translator to name beside a translation, or null when it's BaniDB's own: everything
 * comes through BaniDB (said once, in the page's footer), so "· BaniDB" on every line said
 * nothing. Named translators (Manmohan Singh, Prof. Sahib Singh…) are still always shown.
 */
export function translatorName(key: string): string | null {
  return key === "bdb" ? null : sourceName(key);
}
