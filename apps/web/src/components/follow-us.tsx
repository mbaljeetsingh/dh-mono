import { SOCIALS } from "@dh/core";

/** Under the store badges: the same Hukamnama, where people already scroll each morning. */
export function FollowUs() {
  return (
    <section aria-labelledby="follow-us" className="flex flex-col gap-2">
      <h2
        id="follow-us"
        className="text-[0.7rem] font-semibold tracking-widest text-subtle-foreground uppercase"
      >
        Follow
      </h2>
      <p className="flex gap-4 text-sm">
        {SOCIALS.map((s) => (
          <a
            key={s.name}
            href={s.url}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            {s.name}
          </a>
        ))}
      </p>
    </section>
  );
}
