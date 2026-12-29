import { amritsarDate, hasWrongText, parseDaySearch } from "@dh/core";
import { createFileRoute, notFound } from "@tanstack/react-router";

import { DayView } from "@/components/day-view";
import { getDay } from "@/days";
import { dayHead } from "@/lib/head";

export const Route = createFileRoute("/$date")({
  // `?t=` and `?line=` are read in the browser only, so every visitor shares the cached page.
  validateSearch: parseDaySearch,
  loader: async ({ params }) => {
    const page = await getDay({ data: params.date });
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) => dayHead(loaderData?.day, `/${loaderData?.day.date ?? ""}`),
  // A past day's page is final, so void.config.ts caches it for a day. Today's isn't yet:
  // the Katha and the line timings land hours after the Hukamnama, so it is cached only
  // briefly, as `/` is. So is a day shown with its old text because BaniDB couldn't be asked
  // for the new one (days.server.ts). `x-revalidate` is Void's per-response cache time.
  headers: ({ loaderData }) =>
    loaderData && (loaderData.day.date === amritsarDate(new Date()) || hasWrongText(loaderData.day))
      ? { "x-revalidate": "300" }
      : undefined,
  component: DatePage,
});

function DatePage() {
  return <DayView page={Route.useLoaderData()} search={Route.useSearch()} />;
}
