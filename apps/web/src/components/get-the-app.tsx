import { STORE_URLS } from "@/lib/stores";

/**
 * The store badges, under Listen: the app is where the morning alert and background audio
 * work properly. Apple's and Google's own badge artwork (`public/badges/`), as both
 * require. Hidden until a listing is live (`STORE_URLS`).
 */
export function GetTheApp() {
  const stores = [
    { href: STORE_URLS.ios, src: "/badges/app-store.svg", alt: "Download on the App Store" },
    { href: STORE_URLS.android, src: "/badges/google-play.png", alt: "Get it on Google Play" },
  ].filter((s) => s.href);
  if (stores.length === 0) return null;
  return (
    <section aria-labelledby="get-the-app" className="flex flex-col gap-2">
      <h2
        id="get-the-app"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
      >
        Get the app
      </h2>
      <p className="text-xs text-muted-foreground">
        An alert the moment the Hukamnama is out, and audio that keeps playing.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {stores.map((s) => (
          <a key={s.href} href={s.href} target="_blank" rel="noreferrer">
            <img src={s.src} alt={s.alt} className="h-10 w-auto" />
          </a>
        ))}
      </div>
    </section>
  );
}
