/**
 * Links into a day's page: `?line=6` and `?t=124` (with `audio=katha` for the Katha), read
 * and written by @dh/core's rules, which the app shares. Both cue the audio rather than play
 * it, because browsers block sound nobody asked for.
 */
export { cueFor, parseDaySearch, type Cue, type DaySearch } from "@dh/core";
