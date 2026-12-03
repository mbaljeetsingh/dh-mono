import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { longDate } from "@/lib/shabad";

/**
 * The same date in earlier years, as a row of years. Nothing is fetched until one is
 * opened (BaniDB has no batch call, and a page view shouldn't cost two dozen); the day is
 * built on its first visit and kept after that.
 */
export function OnThisDay({ dates }: { dates: string[] }) {
  if (dates.length === 0) return null;
  return (
    <section aria-labelledby="on-this-day" className="flex flex-col gap-2">
      <h2
        id="on-this-day"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
      >
        On this day
      </h2>
      <nav aria-label="Earlier years" className="flex flex-wrap gap-1">
        {dates.map((d) => (
          <Button
            key={d}
            variant="outline"
            size="xs"
            className="tabular-nums"
            aria-label={longDate(d)}
            render={<Link to="/$date" params={{ date: d }} />}
            nativeButton={false}
          >
            {d.slice(0, 4)}
          </Button>
        ))}
      </nav>
    </section>
  );
}
