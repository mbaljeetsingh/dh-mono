import type { Audio, Day } from "@dh/core";
import { Link } from "@tanstack/react-router";

import { AngPage, type Shown, type View } from "@/components/ang-page";
import { MonthCalendar } from "@/components/month-calendar";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { DayPage } from "@/days";
import { longDate } from "@/lib/shabad";
import { useStored } from "@/lib/use-stored";

/** Desktop: calendar on the left, the Ang page in the centre, listening on the right. */
export function DayView({ page }: { page: DayPage }) {
  const { day, dates } = page;
  const [view, setView] = useStored<View>("hukam:view", "lines");
  const [shown, setShown] = useStored<Shown>("hukam:shown", { en: true, pa: true });
  const latest = dates.at(-1) === day.date;

  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 py-2.5">
          <Link to="/" className="text-base font-semibold tracking-tight">
            Hukam
          </Link>
          <div className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            <time dateTime={day.date}>{longDate(day.date)}</time>
            <span className="hidden sm:inline"> · {day.place.name}</span>
          </div>
          <ToggleGroup
            aria-label="Layout"
            variant="outline"
            size="sm"
            spacing={0}
            value={[view]}
            onValueChange={(v) => {
              const next = v[0] as View | undefined;
              if (next) setView(next);
            }}
          >
            <ToggleGroupItem value="lines">Lines</ToggleGroupItem>
            <ToggleGroupItem value="page">Page</ToggleGroupItem>
          </ToggleGroup>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1240px] flex-1 grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_270px]">
        <main className="min-w-0 px-3 py-6 sm:px-6 lg:order-2">
          <AngPage day={day} view={view} shown={shown} />
        </main>

        <aside className="flex flex-col gap-5 border-t px-4 py-6 lg:order-1 lg:border-t-0 lg:border-r">
          <MonthCalendar date={day.date} held={dates} />
          {view === "lines" && (
            <section className="flex flex-col gap-2">
              <h2 className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase">
                Translations
              </h2>
              <ToggleGroup
                aria-label="Translations"
                variant="outline"
                size="sm"
                multiple
                value={(["en", "pa"] as const).filter((k) => shown[k])}
                onValueChange={(v) => setShown({ en: v.includes("en"), pa: v.includes("pa") })}
              >
                <ToggleGroupItem value="en">English</ToggleGroupItem>
                <ToggleGroupItem value="pa" className="font-gurmukhi" lang="pa">
                  ਪੰਜਾਬੀ
                </ToggleGroupItem>
              </ToggleGroup>
            </section>
          )}
        </aside>

        <aside className="flex flex-col gap-4 border-t px-4 py-6 lg:order-3 lg:border-t-0 lg:border-l">
          <Listen day={day} latest={latest} />
        </aside>
      </div>
    </div>
  );
}

/**
 * SGPC overwrites the same MP3 URL every morning, so the file at the URL is only this day's
 * on the newest day. Older days show no player rather than the wrong recording.
 */
function Listen({ day, latest }: { day: Day; latest: boolean }) {
  const { recitation, katha } = day.audio;
  if (!latest || (!recitation && !katha)) {
    return (
      <p className="text-sm text-muted-foreground">
        Recordings are kept for the latest day only: Darbar Sahib replaces them every morning.
      </p>
    );
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase">
        Listen
      </h2>
      {recitation && <Track label="Hukamnama" audio={recitation} />}
      {katha && <Track label="Katha" audio={katha} />}
    </section>
  );
}

function Track({ label, audio }: { label: string; audio: Audio }) {
  const minutes = audio.durationSec ? Math.round(audio.durationSec / 60) : null;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border bg-background p-3">
      <p className="text-sm font-semibold">
        {label}
        {minutes && <span className="font-normal text-muted-foreground"> · {minutes} min</span>}
      </p>
      <audio controls preload="none" src={audio.url} className="w-full" />
    </div>
  );
}
