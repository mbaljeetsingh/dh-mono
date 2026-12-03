/**
 * The Sikh calendar for a month, from SGPC's Jantri (`@dh/core`'s `jantri`): Sangrand,
 * Masya, Puranmashi, Gurpurabs, Bhagat Sahiban and historical days. Shown under the
 * calendar for the month it's on, and as dots on the calendar's dates.
 */
import { type Observance, type ObservanceKind, observancesBetween } from "@dh/core";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

import { cn } from "@/lib/utils";

/** One dot per date: the most important kind on it. */
const DOT_ORDER: ObservanceKind[] = ["gurpurab", "sangrand", "masya", "puranmashi", "bhagat"];

export const DOT_CLASS: Partial<Record<ObservanceKind, string>> = {
  gurpurab: "bg-primary",
  sangrand: "bg-highlight",
  masya: "bg-muted-foreground",
  puranmashi: "bg-muted-foreground",
  bhagat: "bg-success",
};

/** The same colours as a dot under a calendar date (written out in full for Tailwind). */
const DAY_DOT =
  "[&_button]:after:absolute [&_button]:after:bottom-0.5 [&_button]:after:left-1/2 [&_button]:after:size-1 [&_button]:after:-translate-x-1/2 [&_button]:after:rounded-full";
export const DAY_DOT_CLASS: Partial<Record<ObservanceKind, string>> = {
  gurpurab: `${DAY_DOT} [&_button]:after:bg-primary`,
  sangrand: `${DAY_DOT} [&_button]:after:bg-highlight`,
  masya: `${DAY_DOT} [&_button]:after:bg-muted-foreground`,
  puranmashi: `${DAY_DOT} [&_button]:after:bg-muted-foreground`,
  bhagat: `${DAY_DOT} [&_button]:after:bg-success`,
};

const LABEL: Record<ObservanceKind, string> = {
  sangrand: "Sangrand",
  masya: "Masya",
  puranmashi: "Puranmashi",
  gurpurab: "Gurpurab",
  historical: "Historical day",
  bhagat: "Bhagat Sahiban",
};

/** The month's observances (the month of `month`, a local Date as react-day-picker uses). */
export function observancesInMonth(month: Date): Observance[] {
  const y = month.getFullYear();
  const m = String(month.getMonth() + 1).padStart(2, "0");
  const last = new Date(y, month.getMonth() + 1, 0).getDate();
  return observancesBetween(`${y}-${m}-01`, `${y}-${m}-${last}`);
}

/** Each date's dot kind, for the calendar's modifiers. Historical days get no dot. */
export function dotsByKind(list: Observance[]): Partial<Record<ObservanceKind, Date[]>> {
  const best = new Map<string, ObservanceKind>();
  for (const o of list) {
    if (!DOT_ORDER.includes(o.kind)) continue;
    const had = best.get(o.date);
    if (!had || DOT_ORDER.indexOf(o.kind) < DOT_ORDER.indexOf(had)) best.set(o.date, o.kind);
  }
  const out: Partial<Record<ObservanceKind, Date[]>> = {};
  for (const [date, kind] of best) {
    const [y, m, d] = date.split("-").map(Number) as [number, number, number];
    (out[kind] ??= []).push(new Date(y, m - 1, d));
  }
  return out;
}

/**
 * The month's days, Gurpurabs and the rest first; historical days (often a dozen a month)
 * fold behind a button so the Gurpurabs aren't lost among them.
 */
export function MonthObservances({
  list,
  monthLabel,
  last,
}: {
  list: Observance[];
  monthLabel: string;
  /** The newest day with a Hukamnama: later dates aren't links. */
  last: string;
}) {
  const [all, setAll] = useState(false);
  useEffect(() => setAll(false), [monthLabel]);
  const historical = list.filter((o) => o.kind === "historical").length;
  const shown = all ? list : list.filter((o) => o.kind !== "historical");
  return (
    <section
      aria-labelledby="this-month"
      aria-description={monthLabel}
      className="flex flex-col gap-2"
    >
      <h2
        id="this-month"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
      >
        Important days
      </h2>
      {list.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          SGPC's Jantri for this month isn't in the app yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {shown.map((o) => (
            <li key={`${o.date}-${o.en}`}>
              <DayRow date={o.date} last={last}>
                <span className="w-8 shrink-0 text-xs font-semibold text-subtle-foreground tabular-nums">
                  {Number(o.date.slice(8))}
                  {o.until && o.until.slice(0, 7) === o.date.slice(0, 7)
                    ? `–${Number(o.until.slice(8))}`
                    : ""}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 shrink-0 translate-y-[-1px] rounded-full",
                    DOT_CLASS[o.kind] ?? "bg-border",
                  )}
                />
                <span
                  className={cn(
                    "min-w-0",
                    o.kind === "historical" ? "text-muted-foreground" : "font-medium",
                  )}
                  title={`${o.pa} · ${o.nanakshahi} · ${LABEL[o.kind]}`}
                >
                  {o.en}
                </span>
              </DayRow>
            </li>
          ))}
        </ul>
      )}
      {!all && historical > 0 && (
        <Button variant="ghost" size="xs" className="self-start" onClick={() => setAll(true)}>
          Show {historical} historical {historical === 1 ? "day" : "days"}
        </Button>
      )}
      {list.length > 0 && (
        <p className="text-[0.7rem] text-subtle-foreground">From SGPC's Nanakshahi Jantri.</p>
      )}
    </section>
  );
}

/** A date that has its Hukamnama opens it; one still ahead is plain text. */
function DayRow({
  date,
  last,
  children,
}: {
  date: string;
  last: string;
  children: React.ReactNode;
}) {
  const row = "flex items-baseline gap-2.5 rounded-md px-1.5 py-1 text-sm";
  if (date > last) return <div className={cn(row, "opacity-70")}>{children}</div>;
  return (
    <Link
      to="/$date"
      params={{ date }}
      className={cn(
        row,
        "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
      )}
    >
      {children}
    </Link>
  );
}
