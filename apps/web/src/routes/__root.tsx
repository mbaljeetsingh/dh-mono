import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";

import { settingsScript } from "@/lib/settings";
import appCss from "@/styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      // No theme-color: the page is light or dark by the reader's choice (System by
      // default), which a fixed colour can't follow, and TanStack keeps only one meta per
      // name, so a light/dark pair served the dark one to everyone (#73). Without it the
      // browser tints its bar from the page or the system.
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
      <h1 className="font-display text-lg font-semibold">No Hukamnama for this date</h1>
      <p className="text-sm text-muted-foreground">
        BaniDB has no Hukamnama recorded for this day, or it hasn't been published yet.
      </p>
      <a href="/" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
        Today's Hukamnama
      </a>
    </main>
  );
}
