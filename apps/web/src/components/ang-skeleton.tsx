/**
 * The Ang page's shape while another day loads. A day comes from the server (about a second,
 * more for a past day opened for the first time), and until it does the router keeps the old
 * page up, which read as a freeze: so the centre shows this instead, and the calendar and
 * Listen columns stay where they are.
 */
const LINES = [92, 78, 88, 70, 84, 64, 90, 74];

export function AngSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading the Hukamnama"
      className="mx-auto flex w-full max-w-[640px] animate-pulse flex-col items-center gap-3 px-4 pb-6 sm:px-10"
    >
      <div className="h-4 w-48 rounded bg-muted" />
      <div className="ang-rule mx-auto mb-2 w-1/3" />
      {LINES.map((w, i) => (
        <div key={i} className="flex w-full flex-col items-center gap-2 py-2">
          <div className="h-6 rounded bg-muted" style={{ width: `${w}%` }} />
          <div className="h-3.5 rounded bg-muted/70" style={{ width: `${w - 14}%` }} />
        </div>
      ))}
    </div>
  );
}
