import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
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

  const onLast = month.getFullYear() === last.getFullYear() && month.getMonth() === last.getMonth();

  return (
    <div className="flex flex-col gap-2">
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
        weekStartsOn={1}
        showOutsideDays={false}
        className="w-full bg-transparent p-0 [--cell-size:--spacing(7)]"
      />
      {/* Nothing after today, so "Today" is the way forward after browsing back. */}
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        disabled={onLast && date === range.last}
        onClick={() => {
          setMonth(last);
          if (date !== range.last) void navigate({ to: "/$date", params: { date: range.last } });
        }}
      >
        Today
      </Button>
    </div>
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
