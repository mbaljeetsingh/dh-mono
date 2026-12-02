import type { Day } from "@dh/core";

import { pageDescription, pageTitle } from "@/lib/shabad";

/** Title, description and link previews for a day's page. */
export function dayHead(day: Day | undefined, canonicalPath: string) {
  if (!day) return { meta: [{ title: "Daily Hukamnama" }] };
  const title = pageTitle(day);
  const description = pageDescription(day);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
    ],
    // `/` shows the same day as its date page; search engines should index the date page.
    links: [{ rel: "canonical", href: canonicalPath }],
  };
}
