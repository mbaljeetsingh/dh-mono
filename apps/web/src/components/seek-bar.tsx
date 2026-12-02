import { player, usePlayer } from "@/lib/player";
import { formatTime, stops } from "@/lib/timeline";
import { cn } from "@/lib/utils";

/**
 * The seek bar, with a tick at each line start (recitation) or chapter (Katha). A native
 * range input underneath, so keyboards and screen readers get a real slider.
 */
export function SeekBar({ className, label }: { className?: string; label: string }) {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const track = usePlayer((s) => s.track);
  const ticks = track ? stops(track.lines ?? track.chapters ?? []) : [];
  const max = duration || 1;

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="relative h-5">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-current/15" />
        <div
          className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-primary"
          style={{ width: `${(Math.min(position, max) / max) * 100}%` }}
        />
        {duration > 0 &&
          ticks.map((t) => (
            <span
              key={t}
              aria-hidden
              className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-current/45"
              style={{ left: `${(t / max) * 100}%` }}
            />
          ))}
        <input
          type="range"
          min={0}
          max={max}
          step={1}
          value={Math.min(position, max)}
          disabled={!duration}
          aria-label={label}
          aria-valuetext={`${formatTime(position)} of ${formatTime(duration)}`}
          onChange={(e) => player.seek(Number(e.target.value))}
          className="seek-input absolute inset-0 w-full cursor-pointer appearance-none bg-transparent disabled:cursor-default"
        />
      </div>
      <div className="flex justify-between text-[0.7rem] tabular-nums opacity-70">
        <span>{formatTime(position)}</span>
        <span>{duration ? `−${formatTime(duration - position)}` : "--:--"}</span>
      </div>
    </div>
  );
}
