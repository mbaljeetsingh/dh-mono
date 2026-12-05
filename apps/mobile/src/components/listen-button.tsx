/**
 * Play a day's recitation or Katha: the round button above the Ang page, and smaller on a
 * Saved card. The buttons look as they do on the website (apps/web/src/components/listen.tsx).
 *
 * On a saved day the button also carries its download (DownloadControl): ↓ to keep that
 * recording on the phone, ✓ once it's here.
 */
import { recordingFor, type Day } from "@dh/core";
import { Pause, Play } from "lucide-react-native";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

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
  saved,
  compact = false,
}: {
  day: Day;
  kind: TrackKind;
  /** The day is saved, so its recording may be downloaded. */
  saved: boolean;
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
  const starting = usePlayer((s) => s.playing && s.position === 0);
  const audio = recordingFor(day, kind);
  const label = kind === "recitation" ? "Hukamnama" : "Katha";
  // Disabled, saying so, when SGPC doesn't have this day's file (yet). A recording the day
  // carries was seen at SGPC by the poll, so it's there whatever an earlier check said.
  const available = useRecordingAvailable(audio.url, !!day.audio[kind]);
  const missing = !day.audio[kind] && available === false && !active;
  const view = useDownloadView(day, kind);
  // ↓ only for a recording SGPC is known to have; one already on its way or here, always.
  const offer =
    saved && !missing && (!!day.audio[kind] || available === true || view.state !== "none");
  const note = offer ? downloadNote(view) : null;

  const onPress = () => {
    if (active) return player.toggle();
    const track = trackFor(day, kind);
    if (track) player.open(track);
  };

  const on = active && playing;
  const PlayIcon = on ? Pause : Play;
  const second = missing
    ? "Not available yet"
    : (note ?? (audio.durationSec ? `${Math.round(audio.durationSec / 60)} min` : null));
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
        accessibilityLabel={`${on ? "Pause" : "Play"} ${label}`}
        accessibilityHint={
          missing ? `Darbar Sahib hasn't put up the ${label} recording yet` : undefined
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
    </View>
  );
}
