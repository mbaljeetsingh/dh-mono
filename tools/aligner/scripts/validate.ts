/**
 * Does the aligner's output fit the contract? Merges each Audio file into the
 * Day under `audio.recitation` / `audio.katha` and parses it with @dh/core's
 * Day schema, then checks what the schema cannot: that `verse` indexes a
 * verse that exists, and that lines are sorted and do not overlap, which
 * read-along's binary search (verseAt) silently depends on.
 *
 *   vpx scripts/validate.ts --day day.json [--recitation r.json] [--katha k.json] [--out merged.json]
 *
 * With no flags, checks today's fixtures in ../fixtures.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  parseDay,
  sgpcAudioUrl,
  verseAt,
  timingsMatch,
  type Audio,
  type AudioKind,
} from "@dh/core";

const { values } = parseArgs({
  options: {
    day: { type: "string" },
    recitation: { type: "string" },
    katha: { type: "string" },
    out: { type: "string" },
  },
});

const fixtures = new URL("../fixtures/", import.meta.url);
const read = (path: string | URL) => JSON.parse(readFileSync(path, "utf8")) as unknown;
const dayPath = values.day ?? new URL("day-2026-12-02.json", fixtures);
const recitationPath = values.day
  ? values.recitation
  : new URL("recitation-2026-12-02.json", fixtures);
const kathaPath = values.day ? values.katha : new URL("katha-2026-12-02.json", fixtures);

const base = read(dayPath) as { audio?: Record<string, unknown> };
const merged = {
  ...base,
  audio: {
    ...base.audio,
    ...(recitationPath && { recitation: read(recitationPath) }),
    ...(kathaPath && { katha: read(kathaPath) }),
  },
};
const day = parseDay(merged);

const problems: string[] = [];
const n = day.verses.length;
function checkAudio(kind: string, audio: Audio | undefined) {
  if (!audio) return;
  if (!audio.lastModified)
    problems.push(`${kind}: no lastModified, so timingsMatch() never trusts it`);
  else {
    if (!timingsMatch({ ...audio, lines: [{ verse: 0, start: 0, end: 1 }] }, audio.lastModified))
      problems.push(`${kind}: lastModified does not round-trip through timingsMatch()`);
  }
  // Each day has its own dated file at SGPC. Its Last-Modified can fall on a later date
  // (SGPC sometimes uploads a day again), so the URL is what ties the audio to the day.
  if (audio.url !== sgpcAudioUrl(day.date, kind as AudioKind))
    problems.push(`${kind}: ${audio.url} is not SGPC's ${kind} file for ${day.date}`);
  const lines = audio.lines ?? [];
  lines.forEach((l, i) => {
    if (l.verse >= n) problems.push(`${kind} line ${i}: verse ${l.verse} of ${n}`);
    if (l.end <= l.start) problems.push(`${kind} line ${i}: ends before it starts`);
    const next = lines[i + 1];
    if (next && next.start < l.end) problems.push(`${kind} line ${i}: overlaps the next`);
    if (audio.durationSec && l.end > audio.durationSec + 0.5)
      problems.push(`${kind} line ${i}: ends after the audio does`);
    if (verseAt(lines, (l.start + l.end) / 2) !== l.verse)
      problems.push(`${kind} line ${i}: verseAt() does not find it`);
  });
  const chapters = audio.chapters ?? [];
  chapters.forEach((c, i) => {
    if (c.verse !== undefined && c.verse >= n)
      problems.push(`${kind} chapter ${i}: verse ${c.verse} of ${n}`);
    if (c.verse === undefined && !c.label)
      problems.push(`${kind} chapter ${i}: neither verse nor label`);
    const next = chapters[i + 1];
    if (next && next.start < c.start) problems.push(`${kind} chapter ${i}: out of order`);
  });
}
checkAudio("recitation", day.audio.recitation);
checkAudio("katha", day.audio.katha);

if (values.out) writeFileSync(values.out, JSON.stringify(day, null, 2) + "\n");
const r = day.audio.recitation;
const k = day.audio.katha;
const found = new Set(r?.lines?.map((l) => l.verse));
console.log(
  `${day.date}: parses as a Day. Recitation: ${r?.lines?.length ?? 0} lines, ${found.size}/${n} verses. ` +
    `Katha: ${k?.chapters?.length ?? 0} chapters.`,
);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
