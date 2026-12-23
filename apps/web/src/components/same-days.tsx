import { datesByYear } from "@dh/core";
import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { longDate, shortDate } from "@/lib/shabad";
import { useList } from "@/lib/use-list";
import { cn } from "@/lib/utils";

/** Dates shown before "Show all", then years shown before "Earlier years". */
const RECENT_DAYS = 5;
const RECENT_YEARS = 2;

/**
 * The other days this Hukamnama came, verse for verse. A date opens its day and plays nothing:
 * some old recordings are missing at SGPC. Nothing at all if it came on no other day.
 */
export function SameDays({ date }: { date: string }) {
  const dates = useList<string>(`/api/days/${date}/same`);
  const [all, setAll] = useState(false);
  const [earlier, setEarlier] = useState(false);
  if (!dates?.length) return null;
  const years = datesByYear(dates);
  return (
    <section aria-labelledby="same-days" className="rounded-xl bg-muted p-4 lg:p-3.5">
      <h2 id="same-days" className="font-semibold lg:text-[0.9375rem]">
        This Hukamnama on other days
      </h2>
      <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
        Each has its own recitation, and most have their own Katha.
      </p>
      {all ? (
        <>
          <dl className="mt-3 flex flex-col gap-2">
            {years.slice(0, earlier ? undefined : RECENT_YEARS).map((y) => (
              <div key={y.year} className="flex gap-2">
                <dt className="w-9 shrink-0 text-xs/9 font-semibold text-subtle-foreground tabular-nums lg:text-xs/7.5">
                  {y.year}
                </dt>
                <dd className="flex flex-wrap gap-1.5">
                  {y.dates.map((d) => (
                    <DayPill key={d} date={d} />
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          {!earlier && years.length > RECENT_YEARS && (
            <Button variant="link" size="sm" className="mt-1 px-0" onClick={() => setEarlier(true)}>
              Earlier years
              <ChevronDown />
            </Button>
          )}
        </>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2 lg:gap-1.5">
          {dates.slice(0, RECENT_DAYS).map((d) => (
            <DayPill key={d} date={d} year />
          ))}
          {dates.length > RECENT_DAYS && (
            <Button
              variant="link"
              className="h-9 px-3 lg:h-7.5 lg:px-2 lg:text-xs"
              onClick={() => setAll(true)}
            >
              Show all
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function DayPill({ date, year = false }: { date: string; year?: boolean }) {
  return (
    <Link
      to="/$date"
      params={{ date }}
      aria-label={longDate(date)}
      className={cn(
        buttonVariants({ variant: "outline" }),
        "h-9 rounded-full px-3 tabular-nums shadow-none lg:h-7.5 lg:px-2.5 lg:text-xs",
      )}
    >
      {shortDate(date, false, year)}
    </Link>
  );
}
