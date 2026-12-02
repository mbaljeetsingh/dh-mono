import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";

import { themeScript } from "@/components/theme-toggle";
import appCss from "@/styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#ffffff" },
      { title: "Daily Hukamnama" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  component: RootDocument,
  notFoundComponent: NotFound,
});

function RootDocument() {
  return (
    // The theme script adds `dark` before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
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
      <p className="text-sm text-muted-foreground">We don't have this day yet.</p>
      <a href="/" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
        Today's Hukamnama
      </a>
    </main>
  );
}
