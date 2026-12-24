import { dayLabel, type DaySummary, monthDates, type Observance, summaryDetail } from "@dh/core";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { DOT_CLASS, MonthObservances } from "@/components/month-observances";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useList } from "@/lib/use-list";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { cn } from "@/lib/utils";

/**
 * The month under the calendar as a list: every day by its line of Gurbani, for finding a
 * Hukamnama half remembered, or only its important days. The choice is kept.
 */
export function MonthList({
  month,
  last,
  observances,
}: {
  /** `2026-12`. */
  month: string;
  /** The newest day with a Hukamnama. */
  last: string;
  observances: Observance[];
}) {
  const settings = useSettings();
  // Only the Jantris SGPC still hosts are held (from March 2025): no choice before that.
  const named = observances.length > 0;
  const important = named && settings.importantDaysOnly;
  return (
    <section aria-label="Days of the month" className="mt-3 flex flex-col gap-2">
      {named && (
        <ToggleGroup
          aria-label="Days to list"
          size="sm"
          spacing={0.5}
          value={[important ? "important" : "every"]}
          onValueChange={([v]) => v && updateSettings({ importantDaysOnly: v === "important" })}
          className="w-full rounded-lg bg-muted p-0.5"
        >
          <Tab value="every">Every day</Tab>
          <Tab value="important">Important days</Tab>
        </ToggleGroup>
      )}
      {important ? (
        <MonthObservances key={month} list={observances} last={last} />
      ) : (
        <EveryDay key={month} month={month} last={last} named={named} />
      )}
      {named && (
        <p className="text-[0.7rem] text-subtle-foreground">From SGPC's Nanakshahi Jantri.</p>
      )}
    </section>
  );
}

function Tab({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <ToggleGroupItem
      value={value}
      className="flex-1 text-muted-foreground aria-pressed:bg-background aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:shadow-xs lg:h-7 lg:px-1 lg:text-xs"
    >
      {children}
    </ToggleGroupItem>
  );
}

/** Days shown before "Show all". */
const RECENT_DAYS = 7;

function EveryDay({ month, last, named }: { month: string; last: string; named: boolean }) {
  const list = useList<DaySummary>(`/api/months/${month}`);
  const [all, setAll] = useState(false);
  // An old month the nightly sweep hasn't reached yet: a column of bare dates says nothing the
  // calendar doesn't.
  if (list?.length === 0 && !named) return null;
  const dates = monthDates(month, last);
  return (
    <>
      <ol className="flex flex-col divide-y">
        {dates.slice(0, all ? undefined : RECENT_DAYS).map((date) => (
          <li key={date}>
            <DayRow date={date} day={list && (list.find((d) => d.date === date) ?? undefined)} />
          </li>
        ))}
      </ol>
      {!all && dates.length > RECENT_DAYS && (
        <Button variant="ghost" size="xs" className="self-start" onClick={() => setAll(true)}>
          Show all {dates.length} days
        </Button>
      )}
    </>
  );
}

/** `day` is null while the month loads, and undefined for a day not in the list yet: it opens. */
function DayRow({ date, day }: { date: string; day: DaySummary | null | undefined }) {
  const label = dayLabel(date);
  return (
    <Link
      to="/$date"
      params={{ date }}
      className="flex gap-2.5 rounded-md px-1 py-2.5 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none lg:gap-2 lg:px-0.5 lg:py-1.5"
    >
      <span className="w-9 shrink-0 text-center lg:w-5.5">
        <span className="block text-lg/6 font-semibold tabular-nums lg:text-[0.8125rem]/5">
          {Number(date.slice(8))}
        </span>
        <span className="block text-xs text-muted-foreground lg:hidden">{weekday(date)}</span>
      </span>
      <span className="min-w-0 flex-1">
        {day ? (
          <>
            <span
              lang="pa"
              className="block truncate font-gurmukhi text-[1.0625rem]/6 font-bold text-verse lg:text-[0.9rem]/5"
            >
              {day.line}
            </span>
            <span className="block truncate text-xs text-subtle-foreground lg:hidden">
              {summaryDetail(day)}
            </span>
          </>
        ) : (
          day === null && (
            <span aria-hidden className="flex h-10 items-center lg:h-5">
              <span className="h-4 w-4/5 animate-pulse rounded bg-muted" />
            </span>
          )
        )}
        {label && (
          <span className="mt-0.5 flex items-baseline gap-2 text-[0.8125rem]/4.5 font-medium lg:gap-1.5 lg:text-xs/4">
            <span
              aria-hidden
              className={cn(
                "size-2 shrink-0 rounded-full lg:size-1.5 lg:-translate-y-px",
                DOT_CLASS[label.kind] ?? "bg-border",
              )}
            />
            {label.text}
          </span>
        )}
      </span>
    </Link>
  );
}

const weekday = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
