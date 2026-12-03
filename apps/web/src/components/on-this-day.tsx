import type { Day } from "@dh/core";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { type DaySummary, summary } from "@/lib/day-summary";
import { longDate } from "@/lib/shabad";

/** Years shown before "Show all": each one not held yet costs a BaniDB call (once, ever). */
const RECENT_YEARS = 5;

/**
 * The same date in earlier years, newest first, one line each: the year and its Rahao
 * line. Years not held yet are fetched here, two at a time (each request builds that day
 * on the server and keeps it), so the list fills in as it's read and every later reader
 * gets it straight from storage. A year BaniDB has nothing for drops out.
 */
export function OnThisDay({ days }: { days: DaySummary[] }) {
  const [loaded, setLoaded] = useState<Record<string, DaySummary | null>>({});
  const [all, setAll] = useState(false);
  const key = days[0]?.date.slice(4);
  useEffect(() => {
    setLoaded({});
    setAll(false);
  }, [key]);

  const visible = days.slice(0, all ? undefined : RECENT_YEARS);
  useEffect(() => {
    const queue = visible.filter((d) => !d.line && !(d.date in loaded)).map((d) => d.date);
    let live = true;
    const worker = async () => {
      for (let next = queue.shift(); next && live; next = queue.shift()) {
        const at = next;
        const found = await fetch(`/api/days/${at}`)
          .then((r) => (r.ok ? (r.json() as Promise<Day>) : null))
          .then((day) => (day ? summary(day) : null))
          .catch(() => undefined);
        // undefined (network trouble): keep the placeholder; null: no Hukamnama that day.
        if (live && found !== undefined) setLoaded((l) => ({ ...l, [at]: found }));
      }
    };
    void Promise.all([worker(), worker()]);
    return () => {
      live = false;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, all]);

  const rows = visible
    .map((d) => (!d.line && d.date in loaded ? loaded[d.date] : d))
    .filter((d): d is DaySummary => d !== null);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="on-this-day" className="flex flex-col gap-2">
      <h2
        id="on-this-day"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
      >
        On this day
      </h2>
      <ul className="flex flex-col">
        {rows.map((d) => (
          <li key={d.date}>
            <Link
              to="/$date"
              params={{ date: d.date }}
              aria-label={longDate(d.date)}
              title={d.ang ? `Ang ${d.ang} · ${d.raag}` : undefined}
              className="flex items-baseline gap-3 rounded-md px-1.5 py-1.5 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className="w-8 shrink-0 text-xs font-semibold text-subtle-foreground tabular-nums">
                {d.date.slice(0, 4)}
              </span>
              {d.line ? (
                <span lang="pa" className="min-w-0 truncate font-gurmukhi text-sm text-verse">
                  {d.line}
                </span>
              ) : (
                <span
                  aria-hidden
                  className="h-3.5 w-full animate-pulse self-center rounded bg-muted"
                />
              )}
            </Link>
          </li>
        ))}
      </ul>
      {!all && days.length > RECENT_YEARS && (
        <Button variant="ghost" size="xs" className="self-start" onClick={() => setAll(true)}>
          Show all {days.length} years
        </Button>
      )}
    </section>
  );
}
