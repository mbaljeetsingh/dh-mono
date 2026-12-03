import { STORE_URLS } from "@/lib/stores";
import { cn } from "@/lib/utils";

/**
 * The store badges, under Listen: the app is where the morning alert and background audio
 * work properly. Apple's and Google's own badge artwork (`public/badges/`), as both stores
 * require. A store whose listing isn't live yet (`STORE_URLS` empty) shows its badge
 * greyed out and not a link, with "Coming soon".
 */
export function GetTheApp() {
  const stores = [
    {
      href: STORE_URLS.ios,
      src: "/badges/app-store.svg",
      alt: "Download on the App Store",
      size: "h-9",
    },
    // Google's PNG carries its own clear margin (about 7.5% each side), so it's drawn
    // larger and pulled in to sit the same size as Apple's.
    {
      href: STORE_URLS.android,
      src: "/badges/google-play.png",
      alt: "Get it on Google Play",
      size: "-my-[0.36rem] -mx-[0.36rem] h-[3.1rem]",
    },
  ];
  const live = stores.some((s) => s.href);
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
        {!live && " Coming soon to iPhone and Android."}
      </p>
      {/* Side by side, as the stores show them; sized to fit the 248px column. */}
      <div className="flex items-center gap-2">
        {stores.map((s) =>
          s.href ? (
            <a key={s.alt} href={s.href} target="_blank" rel="noreferrer">
              <img src={s.src} alt={s.alt} className={cn(s.size, "w-auto")} />
            </a>
          ) : (
            <img
              key={s.alt}
              src={s.src}
              alt={`${s.alt} (coming soon)`}
              aria-disabled
              className={cn(s.size, "w-auto opacity-40 grayscale select-none")}
            />
          ),
        )}
      </div>
    </section>
  );
}
