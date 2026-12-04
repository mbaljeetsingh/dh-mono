import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DAY_DOT_CLASS,
  dotsByKind,
  MonthObservances,
  observancesInMonth,
} from "@/components/month-observances";
import { Calendar } from "@/components/ui/calendar";
import type { DateRange } from "@/days";

/**
 * shadcn's Calendar on the day shown, Monday first. Every date of the archive can be
 * opened (a past day nobody has asked for is built on its first view), so the month and
 * year dropdowns reach back to 2002.
 *
 * react-day-picker works in local `Date`s; days are built from their parts, so server and
 * browser agree on the numbers whatever their time zones.
 */
export function MonthCalendar({ date, range }: { date: string; range: DateRange }) {
  const navigate = useNavigate();
  const selected = toDate(date);
  const [month, setMonth] = useState(selected);
  // Follow the page when the date changes (prev/next, a link), but let the reader browse.
  useEffect(() => setMonth(toDate(date)), [date]);
  const first = toDate(range.first);
  const last = toDate(range.last);

  const observances = observancesInMonth(month);
  const dots = dotsByKind(observances);
  const monthLabel = month.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <section aria-labelledby="calendar-heading" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2
          id="calendar-heading"
          className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
        >
          Calendar
        </h2>
        {/* The way back after browsing the years; dimmed when already there, as in the app. */}
        <Button
          variant="ghost"
          size="xs"
          className="-my-1 -mr-1.5"
          disabled={date === range.last && toIso(month).slice(0, 7) === range.last.slice(0, 7)}
          onClick={() => {
            setMonth(last);
            void navigate({ to: "/$date", params: { date: range.last } });
          }}
        >
          Today
        </Button>
      </div>
      <Calendar
        mode="single"
        required
        selected={selected}
        onSelect={(d) => void navigate({ to: "/$date", params: { date: toIso(d) } })}
        month={month}
        onMonthChange={setMonth}
        captionLayout="dropdown"
        startMonth={first}
        endMonth={last}
        disabled={[{ before: first }, { after: last }]}
        // "Today" is the newest Hukamnama, not the clock's date: before the morning's poll
        // the clock's day is greyed out, and a ring on it looked like a mistake.
        today={last}
        weekStartsOn={1}
        showOutsideDays={false}
        className="w-full bg-transparent p-0 [--cell-size:--spacing(6.5)]"
        // A dot under each date with a Gurpurab, Sangrand, Masya, Puranmashi or Bhagat's day.
        modifiers={dots}
        modifiersClassNames={DAY_DOT_CLASS}
      />
      <MonthObservances list={observances} monthLabel={monthLabel} last={range.last} />
    </section>
  );
}

function toDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

function toIso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
