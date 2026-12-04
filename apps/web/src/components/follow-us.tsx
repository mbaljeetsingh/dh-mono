import { SOCIALS } from "@dh/core";

import { Button } from "@/components/ui/button";

/** Under the store badges: our pages, and how to write to us. */
export function FollowUs() {
  return (
    <section aria-labelledby="follow-us" className="flex flex-col gap-1">
      <h2
        id="follow-us"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
      >
        Follow
      </h2>
      <p className="-ml-2 flex">
        {SOCIALS.map((s) => (
          <Button
            key={s.name}
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label={s.name}
            nativeButton={false}
            render={<a href={s.url} target="_blank" rel="noreferrer" />}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d={s.icon} />
            </svg>
          </Button>
        ))}
      </p>
    </section>
  );
}
