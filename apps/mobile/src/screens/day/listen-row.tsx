/**
 * Above the Ang page: play the day's recitation or Katha, save the day, share.
 *
 * Playing stays on this page, so the lines light where they are read; the
 * mini player above the tabs opens Now Playing.
 */
import { recordingFor, type Day } from "@dh/core";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { player, trackFor, usePlayer } from "@/audio/player";
import { Icon } from "@/components/icon";
import { useSaved } from "@/hooks/use-saved";
import { openShareMenu } from "@/hooks/use-share";
import { useRecordingAvailable } from "@/hooks/use-recording-available";
import { askForTimings } from "@/hooks/use-day";
import { useColors } from "@/hooks/use-theme";
import { cn } from "@/utils/cn";
import type { TrackKind } from "@/utils/player-store";
import { clock } from "@/utils/timeline";

export function ListenRow({ day, vaak = false }: { day: Day; vaak?: boolean }) {
  const colors = useColors();
  const saved = useSaved();
  const daySaved = saved.isDaySaved(day, vaak);

  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-2">
        {/* Every Hukamnama day has its dated recordings at SGPC; a Vaak is not a day's
            Hukamnama, so it has none. */}
        {vaak ? null : <ListenButton day={day} kind="recitation" />}
        {vaak ? null : <ListenButton day={day} kind="katha" />}
        <View className="flex-1" />
        <Pressable
          accessibilityLabel={daySaved ? "Remove from Saved" : "Save this Hukamnama"}
          hitSlop={8}
          onPress={() => saved.toggleDay(day, vaak)}
          className="size-10 items-center justify-center rounded-full active:bg-muted"
        >
          <Icon
            sf={daySaved ? "heart.fill" : "heart"}
            md="favorite"
            color={daySaved ? colors.primary : colors.mutedForeground}
          />
        </Pressable>
        <Pressable
          accessibilityLabel="Share"
          hitSlop={8}
          onPress={() => openShareMenu(day, { vaak })}
          className="size-10 items-center justify-center rounded-full active:bg-muted"
        >
          <Icon sf="square.and.arrow.up" md="share" color={colors.mutedForeground} />
        </Pressable>
      </View>
      <TimingsNote day={day} />
    </View>
  );
}

function ListenButton({ day, kind }: { day: Day; kind: TrackKind }) {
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
  // Disabled, saying so, when SGPC doesn't have this day's file (yet).
  const available = useRecordingAvailable(audio.url);
  const missing = available === false && !active;

  const onPress = () => {
    if (active) return player.toggle();
    const track = trackFor(day, kind);
    if (track) player.open(track);
  };

  const on = active && playing;
  return (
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
        "h-10 flex-row items-center gap-2 rounded-full px-4",
        active ? "bg-primary" : "bg-muted active:bg-secondary",
        missing && "opacity-50",
      )}
    >
      {on && starting ? (
        <ActivityIndicator size="small" color={colors.primaryForeground} />
      ) : (
        <Icon
          sf={on ? "pause.fill" : "play.fill"}
          md={on ? "pause" : "play_arrow"}
          size={14}
          color={active ? colors.primaryForeground : colors.foreground}
        />
      )}
      <Text
        className={cn(
          "text-sm font-semibold",
          active ? "text-primary-foreground" : "text-foreground",
        )}
      >
        {label}
      </Text>
      {missing ? (
        <Text className="text-xs text-muted-foreground">Not available yet</Text>
      ) : audio.durationSec ? (
        <Text
          className={cn(
            "text-xs tabular-nums",
            active ? "text-primary-foreground" : "text-muted-foreground",
          )}
        >
          {clock(audio.durationSec)}
        </Text>
      ) : null}
    </Pressable>
  );
}

/**
 * Said plainly when this day's audio is playing without lit lines: either no
 * timings exist yet (a past day nobody has opened: they're asked for, and
 * arrive within minutes), or they were made from a different file (SGPC
 * sometimes uploads a day's file again).
 */
function TimingsNote({ day }: { day: Day }) {
  const untimed = usePlayer(
    (s) =>
      s.track?.day.date === day.date &&
      !s.track.audio.lines?.length &&
      !s.track.audio.chapters?.length,
  );
  useEffect(() => {
    if (untimed) askForTimings(day.date);
  }, [untimed, day.date]);
  const note = usePlayer((s) => {
    if (s.track?.day.date !== day.date || s.track.day.shabad.id !== day.shabad.id) return null;
    if (!s.track.audio.lines?.length && !s.track.audio.chapters?.length) {
      return s.track.kind === "recitation"
        ? "Read-along for this recording is being prepared; lines will light the next time it's opened. The audio plays as usual."
        : "Chapters for this Katha are being prepared; they'll follow the next time it's opened. The audio plays as usual.";
    }
    if (s.lastModified === undefined || s.trusted) return null;
    if (s.lastModified === null) {
      return "Couldn't check which recording is at the link, so lines won't light.";
    }
    return s.track.kind === "recitation"
      ? "The file at SGPC's link has changed since these line timings were made, so lines won't light."
      : "The file at SGPC's link has changed since these chapters were made, so they won't follow.";
  });
  return note ? <Text className="text-xs text-subtle-foreground">{note}</Text> : null;
}
