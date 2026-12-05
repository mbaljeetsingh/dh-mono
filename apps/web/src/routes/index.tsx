import { parseDaySearch } from "@dh/core";
import { createFileRoute, notFound } from "@tanstack/react-router";

import { DayView } from "@/components/day-view";
import { getToday } from "@/days";
import { dayHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  // `?t=` and `?line=` are read in the browser only, so every visitor shares the cached page.
  validateSearch: parseDaySearch,
  loader: async () => {
    const page = await getToday();
    if (!page) throw notFound();
    return page;
  },
  // Its own address: the home page is a page of its own for search, not today's date page
  // (which changes daily). Each date page is canonical for itself.
  head: ({ loaderData }) => dayHead(loaderData?.day, "/"),
  component: TodayPage,
});

function TodayPage() {
  return <DayView page={Route.useLoaderData()} search={Route.useSearch()} />;
}
