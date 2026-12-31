import { cueFor, type DaySearch, shareContent, shiftDate } from "@dh/core";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { AngPage } from "@/components/ang-page";
import { AngSkeleton } from "@/components/ang-skeleton";
import { DownloadButton } from "@/components/download-button";
import { FollowUs } from "@/components/follow-us";
import { GetTheApp } from "@/components/get-the-app";
import { LineSheet } from "@/components/line-sheet";
import { ListenPanel, MiniPlayer } from "@/components/listen";
import { MonthCalendar } from "@/components/month-calendar";
import { NowPlaying } from "@/components/now-playing";
import { OnThisDay } from "@/components/on-this-day";
import { SameDays } from "@/components/same-days";
import { SettingsSheet } from "@/components/settings-sheet";
import { ShareButton } from "@/components/share-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

import type { DayPage } from "@/days";
import { getPlayerState, player, usePlayer } from "@/lib/player";
import { longDate, shortDate } from "@/lib/shabad";
import { followable, playable, trackFor, useRecordings } from "@/lib/use-recordings";
import { useSettingsSync } from "@/lib/use-settings";

/** Desktop: calendar on the left, the Ang page in the centre, listening on the right. */
export function DayView({ page, search }: { page: DayPage; search: DaySearch }) {
  const { day, range } = page;
  useSettingsSync();
  const recordings = useRecordings(day);
  const [sheetVerse, setSheetVerse] = useState<number | null>(null);
  // This page stays mounted from one day to the next, where that line is another one or none:
  // Back with the sheet open, to a shorter Hukamnama, crashed the page.
  const [sheetDate, setSheetDate] = useState(day.date);
  if (sheetDate !== day.date) {
    setSheetDate(day.date);
    setSheetVerse(null);
  }
  const [nowPlaying, setNowPlaying] = useState(false);
  const playingDay = usePlayer((s) => s.track?.day);
  const loadingDay = useLoadingAnotherDay();
  const cue = cueFor(day, search);
  // Every date of the archive opens (a past day is built on its first view), so the
  // neighbours are just the calendar's.
  const prev = shiftDate(day.date, -1);
  const next = shiftDate(day.date, 1);
  // Narrow screens leave out the year, unless the day is from another one.
  const otherYear = day.date.slice(0, 4) !== range.last.slice(0, 4);

  // `?t=` and `?line=`: cue the audio (never play: browsers block it) once the recording can
  // be played.
  const cueRec = cue ? recordings[cue.kind] : undefined;
  useEffect(() => {
    if (!cue || cue.at === null || !playable(cueRec)) return;
    // A line becomes a time through the timings, which only mean something when they're the file's.
    if (cue.verse !== null && search.t === undefined && !followable(cueRec)) return;
    const { track, closed } = getPlayerState();
    if (track || closed) return;
    player.open(trackFor(day, cueRec), { at: cue.at, play: false });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [cueRec?.state]);

  return (
    // Desktop: the window scrolls the shabad (its scrollbar at the window's edge), while the
    // calendar and Listen columns stay pinned beside it.
    <div className="flex min-h-dvh flex-col bg-card pb-16 lg:pb-0">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        {/* A fixed 52px (plus the 1px border): the pinned columns sit just below it. */}
        {/* Desktop: the same three columns as the page below, so the date sits centred over
            the shabad rather than over the whole window. */}
        <div className="mx-auto flex h-13 max-w-[1240px] items-center gap-1 px-2 sm:gap-2 sm:px-4 lg:grid lg:grid-cols-[230px_minmax(0,1fr)_280px] lg:gap-0 lg:px-0">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 px-1 font-display text-base font-semibold lg:px-4"
          >
            <img src="/brand/logo-badge.svg" alt="" className="size-7 rounded-md" />
            Hukamnama
          </Link>
          <nav
            aria-label="Days"
            className="flex min-w-0 flex-1 items-center justify-center gap-0.5"
          >
            <DayLink date={prev >= range.first ? prev : undefined} label="Previous day">
              <ChevronLeft />
            </DayLink>
            <time dateTime={day.date} className="truncate text-sm text-muted-foreground">
              <span className="sm:hidden">
                {shortDate(day.date, false)}
                {/* On its own row: a phone has no room for it beside the date. */}
                {otherYear && (
                  <span className="block text-center text-[0.6875rem] leading-3">
                    {day.date.slice(0, 4)}
                  </span>
                )}
              </span>
              <span className="hidden sm:inline md:hidden">
                {shortDate(day.date, true, otherYear)}
              </span>
              <span className="hidden md:inline">
                {longDate(day.date)} · {day.place.name}
              </span>
            </time>
            <DayLink date={next <= range.last ? next : undefined} label="Next day">
              <ChevronRight />
            </DayLink>
          </nav>
          <div className="flex shrink-0 items-center gap-1 lg:justify-end lg:px-3">
            <SettingsSheet />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1240px] flex-1 grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)_280px]">
        <main className="relative min-w-0 bg-background px-2 py-4 sm:px-6 sm:py-6 lg:order-2 lg:border-x">
          {/* Floats over the page's top corner, so the shabad still starts level with the
              side columns' labels. */}
          <div className="absolute top-3 left-2 sm:top-5 sm:right-14 sm:left-auto">
            <DownloadButton date={day.date} />
          </div>
          <div className="absolute top-3 right-2 sm:top-5 sm:right-5">
            <ShareButton
              variant="ghost"
              size="icon"
              content={shareContent(day)}
              imageOf={day.date}
              label="Share this Hukamnama"
            />
          </div>
          <AngPage day={day} onOpenLine={setSheetVerse} pointedLine={cue?.verse ?? null} />
          {/* Covers the old day while the next loads. It fades in after 150 ms (styles.css),
              so a preloaded or quick day swaps straight in with no flash. */}
          {loadingDay && (
            <div className="day-loading absolute inset-0 z-10 bg-background px-2 py-4 sm:px-6 sm:py-6">
              {/* Sticky, so a reader scrolled down the old day still sees it. */}
              <div className="sticky top-16">
                <AngSkeleton />
              </div>
            </div>
          )}
        </main>

        <aside className="order-2 flex flex-col gap-6 border-t px-4 py-6 lg:sticky lg:top-[53px] lg:order-1 lg:max-h-[calc(100dvh-53px)] lg:self-start lg:overflow-y-auto lg:scroll-quiet lg:border-t-0">
          <MonthCalendar date={day.date} range={range} />
        </aside>

        {/* Desktop: one pinned column. Phones: `contents` lets its parts take their own
            places in the stack: Listen above the shabad, its other days right below it, and
            the rest below the calendar. */}
        <aside className="contents lg:sticky lg:top-[53px] lg:order-3 lg:flex lg:max-h-[calc(100dvh-53px)] lg:flex-col lg:gap-4 lg:self-start lg:overflow-y-auto lg:scroll-quiet lg:px-4 lg:py-6">
          <div className="order-first border-b px-4 py-3 lg:order-none lg:border-0 lg:p-0">
            <ListenPanel
              day={day}
              recordings={recordings}
              onOpenNowPlaying={() => setNowPlaying(true)}
            />
          </div>
          <div className="order-1 border-t px-4 py-6 empty:hidden lg:order-none lg:border-0 lg:p-0">
            <SameDays key={day.date} date={day.date} />
          </div>
          <div className="order-last flex flex-col gap-4 border-t px-4 py-6 lg:order-none lg:border-0 lg:p-0 empty:hidden">
            <OnThisDay days={page.onThisDay} />
            <GetTheApp />
            <FollowUs />
          </div>
        </aside>
      </div>

      <LineSheet
        day={day}
        verse={sheetVerse}
        recordings={recordings}
        onClose={() => setSheetVerse(null)}
      />
      {/* Now Playing shows the playing day, which may not be this page's. */}
      <NowPlaying day={playingDay ?? day} open={nowPlaying} onOpenChange={setNowPlaying} />
      <MiniPlayer onOpenNowPlaying={() => setNowPlaying(true)} />
    </div>
  );
}

function DayLink({
  date,
  label,
  children,
}: {
  date: string | undefined;
  label: string;
  children: React.ReactNode;
}) {
  if (!date) {
    return (
      <Button variant="ghost" size="icon-sm" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`${label}: ${longDate(date)}`}
      render={<Link to="/$date" params={{ date }} />}
      nativeButton={false}
    >
      {children}
    </Button>
  );
}

/**
 * Another day is on its way: the router keeps this page up until it arrives. Only for
 * another path, so `?line=` or `?t=` on this day never cover the page.
 */
function useLoadingAnotherDay(): boolean {
  return useRouterState({
    select: (s) => s.status === "pending" && s.location.pathname !== s.resolvedLocation?.pathname,
  });
}
