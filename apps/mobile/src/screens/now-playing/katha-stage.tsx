/**
 * Katha in Now Playing: the same stage as the recitation. One big line, the
 * line the Giani is explaining, with the chapters before and after dimmed. The
 * chapter list itself is behind the button beside the transport (StopList).
 *
 * Until a line is being explained, the Rahao line, the shabad's centre, holds
 * the stage: while the Katha is still beginning (a minute or more on some
 * days), and while the Giani reads the whole shabad through (a labelled
 * chapter with no single verse).
 */
import { leadVerse, type Chapter, type Day } from "@dh/core";

import { usePlayer } from "@/audio/player";

import { Stage, type Stop } from "./stage";

const FULL_READING = "Reading the full shabad";

/** A chapter as the stage names it: the aligner's own label for the reading is longer. */
const named = (ch: Chapter | undefined): Stop | undefined =>
  ch?.label && /in full/i.test(ch.label) ? { ...ch, label: FULL_READING } : ch;

export function KathaStage({ day }: { day: Day }) {
  const chapters = usePlayer((s) => s.track?.audio.chapters) ?? [];
  const index = usePlayer((s) => s.chapter);
  const chapter = index === null ? undefined : named(chapters[index]);
  const explaining = chapter?.verse !== undefined;

  return (
    <Stage
      day={day}
      verse={chapter?.verse ?? leadVerse(day.verses)}
      caption={
        explaining ? "Now explaining" : chapter ? chapter.label : "The Katha begins shortly…"
      }
      lit={explaining}
      before={index === null ? undefined : named(chapters[index - 1])}
      after={named(chapters[index === null ? 0 : index + 1])}
    />
  );
}
