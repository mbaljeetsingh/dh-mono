/**
 * Today's Hukamnama.
 *
 * Until the poll cron writes real days, every app starts from the recorded
 * fixture (AGENTS.md). Parsed through the contract like any file from the
 * network would be, so the screens are already reading a checked `Day`.
 */
import { parseDay, type Day } from "@dh/core";
import fixture from "@dh/core/fixtures/day-2026-12-01.json";

const today = parseDay(fixture);

export function useDay(): Day {
  return today;
}
