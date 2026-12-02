import { Link } from "@tanstack/react-router";

import { cn } from "@/lib/utils";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** The month around `date`, Monday first. Days we hold a Hukamnama for are links. */
export function MonthCalendar({ date, held }: { date: string; held: string[] }) {
  const [y, m] = date.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const heldSet = new Set(held);
  const month = first.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <section aria-label={month} className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">{month}</h2>
      <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="py-1 font-semibold text-subtle-foreground">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const d = `${y}-${String(m).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
          const base = "grid aspect-square place-items-center rounded-md tabular-nums";
          if (!heldSet.has(d)) {
            return (
              <span key={d} className={cn(base, "text-subtle-foreground/60")}>
                {i + 1}
              </span>
            );
          }
          return (
            <Link
              key={d}
              to="/$date"
              params={{ date: d }}
              aria-current={d === date ? "date" : undefined}
              className={cn(
                base,
                "font-semibold text-foreground hover:bg-accent",
                d === date && "bg-primary text-primary-foreground hover:bg-primary-hover",
              )}
            >
              {i + 1}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
