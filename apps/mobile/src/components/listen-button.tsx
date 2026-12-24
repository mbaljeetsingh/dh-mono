/**
 * Play a day's recitation or Katha: the round button above the Ang page, and smaller on a
 * Saved card. The buttons look as they do on the website (apps/web/src/components/listen.tsx).
 *
 * Every recording SGPC has also carries its download (DownloadControl): ↓ to keep it on the
 * phone (saving the day, if it isn't yet), ✓ once it's here, to remove it.
 *
 * A Katha that was left part-way says how much of it is left, and carries on from there.
 */
import { placeIn, recordingFor, timeLeft, type Day } from "@dh/core";
import { Pause, Play } from "lucide-react-native";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { useListened } from "@/audio/listened";
import { player, trackFor, usePlayer } from "@/audio/player";
import { DownloadControl, downloadNote } from "@/components/download-control";
import { useDownloadView } from "@/hooks/use-downloads";
import { useRecordingAvailable } from "@/hooks/use-recording-available";
import { useColors } from "@/hooks/use-theme";
import { cn } from "@/utils/cn";
import type { TrackKind } from "@/utils/player-store";

export function ListenButton({
  day,
  kind,
  compact = false,
}: {
  day: Day;
  kind: TrackKind;
  /** Smaller, for a Saved card. */
  compact?: boolean;
}) {
  const colors = useColors();
  const active = usePlayer(
    (s) =>
      s.track?.day.date === day.date &&
      s.track.day.shabad.id === day.shabad.id &&
      s.track.kind === kind,
  );
  const playing = usePlayer((s) => s.playing);
  const starting = usePlayer((s) => s.starting);
  const place = useListened((s) => (kind === "katha" ? placeIn(s.places, day.date) : null));
  const audio = recordingFor(day, kind);
  const label = kind === "recitation" ? "Hukamnama" : "Katha";
  // Disabled, saying so, when SGPC doesn't have this day's file (yet). A recording the day
  // carries was seen at SGPC by the poll, so it's there whatever an earlier check said.
  const available = useRecordingAvailable(audio.url, !!day.audio[kind]);
  const missing = !day.audio[kind] && available === false && !active;
  const view = useDownloadView(day, kind);
  // ↓ only for a recording SGPC is known to have; one already on its way or here, always.
  const offer = !missing && (!!day.audio[kind] || available === true || view.state !== "none");
  const note = offer ? downloadNote(view) : null;

  const onPress = () => {
    if (active) return player.toggle();
    const track = trackFor(day, kind);
    if (track) player.open(track);
  };

  const on = active && playing;
  const PlayIcon = on ? Pause : Play;
  const length = audio.durationSec ? `${Math.round(audio.durationSec / 60)} min` : null;
  const second = missing ? "Not available yet" : (note ?? (place ? timeLeft(place) : length));
  return (
    <View
      className={cn(
        "min-w-0 flex-1 flex-row items-center rounded-full border bg-background",
        active ? "border-primary" : "border-border",
        missing && "opacity-50",
      )}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${on ? "Pause" : "Play"} ${label}${place ? `, ${timeLeft(place)}` : ""}`}
        accessibilityHint={
          missing ? `Sri Darbar Sahib hasn't put up the ${label} recording yet` : undefined
        }
        accessibilityState={{ disabled: missing }}
        disabled={missing}
        onPress={onPress}
        className={cn(
          "min-w-0 flex-1 flex-row items-center gap-2 rounded-full p-1 active:bg-muted",
          offer ? "pr-0" : "pr-3",
        )}
      >
        <View
          className={cn(
            "items-center justify-center rounded-full",
            compact ? "size-8" : "size-9",
            missing ? "bg-muted" : "bg-primary",
          )}
        >
          {on && starting ? (
            <ActivityIndicator size="small" color={colors.primaryForeground} />
          ) : (
            <PlayIcon
              size={compact ? 14 : 16}
              color={missing ? colors.mutedForeground : colors.primaryForeground}
            />
          )}
        </View>
        <View className="min-w-0 flex-1">
          <Text
            numberOfLines={1}
            className={cn("font-semibold text-foreground", compact ? "text-[13px]" : "text-sm")}
          >
            {label}
          </Text>
          {second ? (
            <Text numberOfLines={1} className="text-xs text-muted-foreground">
              {second}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {offer ? (
        <DownloadControl day={day} kind={kind} view={view} size={compact ? 20 : 22} />
      ) : null}
      {place ? (
        // Under the words, inside the button's rounded ends.
        <View
          pointerEvents="none"
          className={cn(
            "absolute bottom-px h-0.5 overflow-hidden rounded-full bg-secondary",
            compact ? "left-11" : "left-12",
            offer ? "right-10" : "right-5",
          )}
        >
          <View
            className="h-full rounded-full bg-primary"
            style={{ width: `${(place.at / place.duration) * 100}%` }}
          />
        </View>
      ) : null}
    </View>
  );
}
