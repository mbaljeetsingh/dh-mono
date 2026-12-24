/**
 * A Hukamnama on its Ang page, as Lines (verse by verse, with translations)
 * or as one justified Page: Today, and any day from the Calendar, Random or Saved.
 *
 * While its audio plays, the verse being read lights and is kept in view,
 * unless the reader has just scrolled themselves. Below it are the other days the
 * same Hukamnama came, and "On this day", the same date in earlier years.
 *
 * Opened from a hukamnama.app link, it does what the web page does with the link's
 * `?line=` and `?t=`: scrolls to and marks the line, and cues the recording there.
 */
import {
  cueFor,
  dayName,
  moonOn,
  nanakshahiDate,
  rahaoVerses,
  type Day,
  type DaySearch,
} from "@dh/core";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ScrollView, Text, View, useWindowDimensions, type ScrollViewProps } from "react-native";

import { cueLink, useLitVerse, usePlayer } from "@/audio/player";
import { AngMeta, AngPage } from "@/components/ang-page";
import { VerseWords } from "@/components/gurbani";
import type { DayRef } from "@/hooks/use-day";
import type { PageMode } from "@/hooks/use-page-mode";
import { useReadingSettings } from "@/hooks/use-reading-settings";
import { linkKey } from "@/utils/deep-link";
import { istTime } from "@/utils/format-date";
import { isHeading } from "@/utils/verse-roles";

import { DayActions, ListenRow } from "./listen-row";
import { OnThisDay } from "./on-this-day";
import { PageText } from "./page-text";
import { SameDays } from "./same-days";
import { VerseLine } from "./verse-line";

/** After the reader scrolls, leave the page where they put it for this long. */
const HANDS_OFF_MS = 4000;

/** Time for a freshly opened page to lay out before a link's line is measured. */
const LAYOUT_MS = 300;

export function DayView({
  day,
  dayRef,
  mode,
  random = false,
  refreshControl,
  link = {},
}: {
  day: Day;
  dayRef: DayRef;
  mode: PageMode;
  /** A random shabad, not a day's Hukamnama: no date, no recordings. */
  random?: boolean;
  /** Pull to refresh: another random shabad. */
  refreshControl?: ScrollViewProps["refreshControl"];
  /** A link's `?line=`, `?t=` and `audio=`, acted on once per link. */
  link?: DaySearch;
}) {
  const [settings] = useReadingSettings();
  const lit = useLitVerse(day);
  const playing = usePlayer((s) => s.playing);
  const { height } = useWindowDimensions();

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const lines = useRef(new Map<number, ComponentRef<typeof View>>());
  const touchedAt = useRef(0);
  const linkDone = useRef<string | null>(null);
  const cueDone = useRef<string | null>(null);
  const [pointed, setPointed] = useState<{ verse: number; at: number } | null>(null);

  const rahao = rahaoVerses(day.verses);
  const hasHeading = isHeading(day.verses, 0);

  // Keep the lit line about a third of the way down, where the eye reads.
  useEffect(() => {
    if (lit === null || !playing || mode !== "lines") return;
    if (Date.now() - touchedAt.current < HANDS_OFF_MS) return;
    const line = lines.current.get(lit);
    if (!line || !content.current) return;
    line.measureLayout(content.current, (_x, y) => {
      scroll.current?.scrollTo({ y: Math.max(0, y - height * 0.3), animated: true });
    });
  }, [lit, playing, mode, height]);

  // A link: Today and a day's screen stay mounted, so each link is acted on once, and
  // again for the next one. Keyed by the day too: Today can move on from the phone's copy
  // to a newer day just after a link lands, and the link means the newer one.
  const key = linkKey(day.date, link);
  const cue = key ? cueFor(day, link) : null;

  // A line becomes a time only through the timings, which may reach a held day after it
  // opens (the day is fetched again for them): the audio is cued once they are here, as
  // the web cues once the recording is known.
  const cueKey = key && cue?.at != null ? `${key}@${cue.at}` : null;
  useEffect(() => {
    if (!cue || !cueKey || cueDone.current === cueKey) return;
    cueDone.current = cueKey;
    void cueLink(day, cue, link.t !== undefined);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [cueKey]);

  useEffect(() => {
    if (!key || linkDone.current === key) return;
    linkDone.current = key;
    if (cue?.verse == null) return;
    const verse = cue.verse;
    setPointed({ verse, at: Date.now() });
    // As on the web, only the Lines view scrolls to it: Page is one block of text, with
    // no line of its own to measure.
    if (mode !== "lines") return;
    const timer = setTimeout(() => {
      const line = lines.current.get(verse);
      if (!line || !content.current) return;
      line.measureLayout(content.current, (_x, y) => {
        // Centred, as the web's scrollIntoView({ block: "center" }).
        scroll.current?.scrollTo({ y: Math.max(0, y - height * 0.4), animated: true });
      });
    }, LAYOUT_MS);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <ScrollView
      ref={scroll}
      refreshControl={refreshControl}
      contentInsetAdjustmentBehavior="automatic"
      onScrollBeginDrag={() => (touchedAt.current = Date.now())}
      onMomentumScrollEnd={() => (touchedAt.current = Date.now())}
    >
      <View ref={content} className="gap-3 px-4 pb-28">
        <View className="flex-row items-center">
          <View className="min-w-0 flex-1">{random ? null : <WhatDay day={day} />}</View>
          <DayActions day={day} random={random} />
        </View>

        {random ? null : <ListenRow day={day} />}

        <AngPage>
          {settings.shabadInfo ? <AngMeta shabad={day.shabad} /> : null}
          {mode === "lines" ? (
            <View className="gap-3">
              {day.verses.map((verse, i) => (
                <VerseLine
                  key={verse.id}
                  ref={(view) => {
                    if (view) lines.current.set(i, view);
                    else lines.current.delete(i);
                  }}
                  dayRef={dayRef}
                  verse={verse}
                  index={i}
                  settings={settings}
                  rahao={rahao.has(i)}
                  heading={hasHeading && i === 0}
                  lit={lit === i}
                  pointedAt={pointed?.verse === i ? pointed.at : undefined}
                />
              ))}
            </View>
          ) : (
            <View className="gap-2">
              {hasHeading ? (
                <Text
                  className="text-center font-gurmukhi-bold text-verse"
                  style={{ fontSize: Math.round(settings.textSize * 0.8) }}
                  accessibilityLanguage="pa"
                >
                  <VerseWords
                    verse={day.verses[0]!}
                    visraam={settings.visraam}
                    larivaar={settings.larivaar}
                  />
                </Text>
              ) : null}
              <PageText
                dayRef={dayRef}
                verses={day.verses}
                from={hasHeading ? 1 : 0}
                settings={settings}
                lit={lit}
              />
            </View>
          )}
        </AngPage>

        {/* Keyed by date, so "Show all" starts folded again when Today moves on. */}
        {random ? null : <SameDays key={`same-${day.date}`} date={day.date} />}
        {random ? null : <OnThisDay key={day.date} date={day.date} />}
      </View>
    </ScrollView>
  );
}

/**
 * What day it is in SGPC's Jantri: a Gurpurab, Sangrand or other day by its name, then the
 * Nanakshahi date and when the Hukamnama was put up. A day from before the Jantris we hold
 * says where it is from instead.
 */
function WhatDay({ day }: { day: Day }) {
  const name = dayName(day.date);
  const nanakshahi = nanakshahiDate(day.date);
  const rest = [moonOn(day.date), day.publishedAt && istTime(day.publishedAt)].filter(Boolean);
  return (
    <>
      {name ? (
        <Text numberOfLines={2} className="text-sm font-semibold leading-[18px] text-foreground">
          {name.text}
        </Text>
      ) : null}
      <Text
        numberOfLines={1}
        // Taller than the text needs: Gurmukhi's vowel signs are cut off in 16.
        className="text-xs leading-5 text-subtle-foreground"
        accessibilityLabel={[nanakshahi?.en ?? day.place.name, ...rest].join(", ")}
      >
        {nanakshahi ? (
          <Text className="font-gurmukhi text-[13px]">{nanakshahi.pa}</Text>
        ) : (
          day.place.name
        )}
        {rest.map((text) => ` · ${text}`)}
      </Text>
    </>
  );
}
