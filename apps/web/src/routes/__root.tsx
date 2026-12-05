import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";

import { settingsScript } from "@/lib/settings";
import appCss from "@/styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      // The page's own background in each scheme (tokens.css --background), now that
      // System is the default and a dark phone gets the dark page.
      { name: "theme-color", content: "#ffffff", media: "(prefers-color-scheme: light)" },
      { name: "theme-color", content: "#121720", media: "(prefers-color-scheme: dark)" },
      { title: "Hukamnama" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // The brand mark (packages/tokens/brand/logo-badge.svg): ਹ across an open book.
      { rel: "icon", type: "image/svg+xml", href: "/brand/logo-badge.svg" },
      { rel: "apple-touch-icon", href: "/brand/apple-touch-icon.png" },
    ],
  }),
  component: RootDocument,
  notFoundComponent: NotFound,
});

function RootDocument() {
  return (
    // The settings script writes the reader's choices (theme, view, translations, text
    // size) onto <html> before first paint; see src/lib/settings.ts.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: settingsScript }} />
        <HeadContent />
      </head>
      <body className="antialiased">
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}

function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-lg font-semibold">No Hukamnama for this date</h1>
      <p className="text-sm text-muted-foreground">
        BaniDB has no Hukamnama recorded for this day, or it hasn't been published yet.
      </p>
      <a href="/" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
        Today's Hukamnama
      </a>
    </main>
  );
}
