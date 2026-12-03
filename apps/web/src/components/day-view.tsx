import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Share2, X } from "lucide-react";
import { useEffect, useState } from "react";

import { AngPage } from "@/components/ang-page";
import { LineSheet } from "@/components/line-sheet";
import { ListenPanel, MiniPlayer } from "@/components/listen";
import { MonthCalendar } from "@/components/month-calendar";
import { NowPlaying } from "@/components/now-playing";
import { SettingsSheet } from "@/components/settings-sheet";
import { ShareMenu } from "@/components/share-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { DayPage, DaySummary } from "@/days";
import { cueFor, dayUrl, type DaySearch } from "@/lib/deep-link";
import { getPlayerState, litVerse, player, usePlayer } from "@/lib/player";
import type { View } from "@/lib/settings";
import { longDate } from "@/lib/shabad";
import { dayShare, shabadText } from "@/lib/share";
import { formatTime } from "@/lib/timeline";
import { playable, trackFor, useRecordings } from "@/lib/use-recordings";
import { dismissBanner, updateSettings, useSettings, useSettingsSync } from "@/lib/use-settings";

/** Desktop: calendar on the left, the Ang page in the centre, listening on the right. */
export function DayView({ page, search }: { page: DayPage; search: DaySearch }) {
  const { day, dates } = page;
  const settings = useSettings();
  useSettingsSync();
  const recordings = useRecordings(day);
  const [sheetVerse, setSheetVerse] = useState<number | null>(null);
  const [nowPlaying, setNowPlaying] = useState(false);
  const cue = cueFor(day, search);
  const index = dates.indexOf(day.date);
  const prev = dates[index - 1];
  const next = dates[index + 1];

  // `?t=` and `?line=`: cue the audio (never play: browsers block it) once the recording
  // is known to be the right one.
  const cueRec = cue ? recordings[cue.kind] : undefined;
  useEffect(() => {
    if (!cue || cue.at === null || !playable(cueRec)) return;
    // A line becomes a time through the timings, which only mean something when trusted.
    if (cue.verse !== null && search.t === undefined && cueRec.state !== "timed") return;
    if (getPlayerState().track) return;
    player.open(trackFor(day, cueRec), { at: cue.at, play: false });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [cueRec?.state]);

  return (
    // Desktop: the window scrolls the shabad (its scrollbar at the window's edge), while the
    // calendar and Listen columns stay pinned beside it.
    <div className="flex min-h-dvh flex-col bg-card pb-16 lg:pb-0">
      <AppBanner />
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        {/* A fixed 52px (plus the 1px border): the pinned columns sit just below it. */}
        <div className="mx-auto flex h-13 max-w-[1240px] items-center gap-1 px-2 sm:gap-2 sm:px-4">
          <Link to="/" className="shrink-0 px-1 text-base font-semibold tracking-tight">
            <span className="sm:hidden">Hukamnama</span>
            <span className="hidden sm:inline">Daily Hukamnama</span>
          </Link>
          <nav
            aria-label="Days"
            className="flex min-w-0 flex-1 items-center justify-center gap-0.5"
          >
            <DayLink date={prev} label="Previous day">
              <ChevronLeft />
            </DayLink>
            <time dateTime={day.date} className="truncate text-sm text-muted-foreground">
              <span className="sm:hidden">{shortDate(day.date, false)}</span>
              <span className="hidden sm:inline md:hidden">{shortDate(day.date, true)}</span>
              <span className="hidden md:inline">
                {longDate(day.date)} · {day.place.name}
              </span>
            </time>
            <DayLink date={next} label="Next day">
              <ChevronRight />
            </DayLink>
          </nav>
          <ToggleGroup
            aria-label="Layout"
            variant="outline"
            size="sm"
            spacing={0}
            value={[settings.view]}
            onValueChange={(v) => {
              const view = v[0] as View | undefined;
              if (view) updateSettings({ view });
            }}
            className="hidden sm:flex"
          >
            <ToggleGroupItem value="lines">Lines</ToggleGroupItem>
            <ToggleGroupItem value="page">Page</ToggleGroupItem>
          </ToggleGroup>
          <PageShare page={page} />
          <SettingsSheet />
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1240px] flex-1 grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)_280px]">
        <main className="min-w-0 bg-background px-2 py-4 sm:px-6 sm:py-6 lg:order-2 lg:border-x">
          {/* On phones the layout switch sits above the page, where the thumb is. */}
          <div className="mb-3 flex justify-center sm:hidden">
            <ToggleGroup
              aria-label="Layout"
              variant="outline"
              size="sm"
              spacing={0}
              value={[settings.view]}
              onValueChange={(v) => {
                const view = v[0] as View | undefined;
                if (view) updateSettings({ view });
              }}
            >
              <ToggleGroupItem value="lines">Lines</ToggleGroupItem>
              <ToggleGroupItem value="page">Page</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <AngPage day={day} onOpenLine={setSheetVerse} pointedLine={cue?.verse ?? null} />
        </main>

        <aside className="flex flex-col gap-6 border-t px-4 py-6 lg:sticky lg:top-[53px] lg:order-1 lg:max-h-[calc(100dvh-53px)] lg:self-start lg:overflow-y-auto lg:scroll-quiet lg:border-t-0">
          <MonthCalendar date={day.date} held={dates} />
          <OnThisDay days={page.onThisDay} />
        </aside>

        <aside className="order-first flex flex-col gap-4 border-b px-4 py-5 lg:sticky lg:top-[53px] lg:order-3 lg:max-h-[calc(100dvh-53px)] lg:self-start lg:overflow-y-auto lg:scroll-quiet lg:border-b-0 lg:py-6">
          <ListenPanel
            day={day}
            recordings={recordings}
            onOpenNowPlaying={() => setNowPlaying(true)}
          />
        </aside>
      </div>

      <LineSheet
        day={day}
        verse={sheetVerse}
        recordings={recordings}
        onClose={() => setSheetVerse(null)}
      />
      <NowPlaying day={day} open={nowPlaying} onOpenChange={setNowPlaying} />
      <MiniPlayer day={day} onOpenNowPlaying={() => setNowPlaying(true)} />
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

/** "Wed 2 Dec", or "2 Dec" where there's no room. */
function shortDate(date: string, weekday: boolean): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: weekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** Share the page, with a link to the moment playing when there is one. */
function PageShare({ page }: { page: DayPage }) {
  const { day } = page;
  const settings = useSettings();
  const kind = usePlayer((s) => (s.track?.date === day.date ? s.track.kind : null));
  const at = usePlayer((s) => Math.floor(s.position));
  const moment =
    kind && at > 0
      ? {
          label: `Link at ${formatTime(at)}`,
          url: dayUrl(day.date, {
            t: at,
            ...(kind === "katha" ? { audio: "katha" as const } : {}),
          }),
        }
      : null;
  const verse = usePlayer((s) => litVerse(s, day.date));
  const content = dayShare(day, dayUrl(day.date));
  return (
    <ShareMenu
      content={content}
      copyText={`${shabadText(day, settings)}\n\n${content.url}`}
      moment={moment}
      image={{ day, format: "status", verse: verse ?? undefined }}
      trigger={
        <Button variant="ghost" size="icon" aria-label="Share this Hukamnama">
          <Share2 />
        </Button>
      }
    />
  );
}

function OnThisDay({ days }: { days: DaySummary[] }) {
  return (
    <section aria-labelledby="on-this-day" className="flex flex-col gap-2">
      <h2
        id="on-this-day"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
      >
        On this day
      </h2>
      {days.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          The Hukamnama from this date in earlier years will appear here as the archive grows.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {days.map((d) => (
            <li key={d.date}>
              <Link
                to="/$date"
                params={{ date: d.date }}
                className="flex gap-3 rounded-md px-1.5 py-1.5 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="text-xs font-semibold text-subtle-foreground tabular-nums">
                  {d.date.slice(0, 4)}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-semibold">
                    Ang {d.ang}{" "}
                    <span className="font-normal text-muted-foreground">· {d.raag}</span>
                  </span>
                  <span lang="pa" className="truncate font-gurmukhi text-sm text-verse">
                    {d.firstLine}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Phones only: background audio and morning alerts work properly only in the app. Hidden
 * by CSS once dismissed, so it never flashes back on load. There's no store link yet.
 */
function AppBanner() {
  return (
    <div className="app-banner flex items-center gap-2 border-b bg-primary-soft py-1.5 pr-1.5 pl-3 text-sm md:hidden">
      <p className="min-w-0 flex-1">
        <span className="font-semibold">Get the app</span> for morning alerts and audio.{" "}
        <span className="text-muted-foreground">Coming soon to iPhone and Android.</span>
      </p>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={dismissBanner}
        aria-label="Dismiss app banner"
      >
        <X />
      </Button>
    </div>
  );
}
