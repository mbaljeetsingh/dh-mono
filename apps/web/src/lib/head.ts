import { type Day, featuredVerses, shareContent, SITE } from "@dh/core";

import { pageDescription, pageTitle } from "@/lib/shabad";

/** Title, description and link previews for a day's page. */
export function dayHead(day: Day | undefined, canonicalPath: string) {
  if (!day) return { meta: [{ title: "Hukamnama" }] };
  return {
    meta: [
      { title: pageTitle(day) },
      { name: "description", content: pageDescription(day) },
      // What WhatsApp, Facebook and others show for a shared link: the day's date, Ang and
      // Rahao under one cover. The day's own images are too tall, and older days have none.
      { property: "og:type", content: "article" },
      { property: "og:site_name", content: "Hukamnama" },
      { property: "og:url", content: `${SITE}${canonicalPath}` },
      { property: "og:title", content: shareContent(day).title },
      {
        property: "og:description",
        content: featuredVerses(day.verses)
          .map((v) => v.gurmukhi)
          .join(" "),
      },
      { property: "og:image", content: `${SITE}/brand/cover.png` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    // `/` shows the same day as its date page; search engines should index the date page.
    links: [{ rel: "canonical", href: canonicalPath }],
  };
}
