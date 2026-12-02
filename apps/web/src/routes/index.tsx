import { createFileRoute, notFound } from "@tanstack/react-router";

import { DayView } from "@/components/day-view";
import { getToday } from "@/days";
import { parseDaySearch } from "@/lib/deep-link";
import { dayHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  // `?t=` and `?line=` are read in the browser only, so every visitor shares the cached page.
  validateSearch: parseDaySearch,
  loader: async () => {
    const page = await getToday();
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData }) => dayHead(loaderData?.day, `/${loaderData?.day.date ?? ""}`),
  component: TodayPage,
});

function TodayPage() {
  return <DayView page={Route.useLoaderData()} search={Route.useSearch()} />;
}
