/**
 * Above the Ang page: play the day's recitation or Katha, save the day, share. The buttons
 * look as they do on the website (apps/web/src/components/listen.tsx).
 *
 * Playing stays on this page, so the lines light where they are read; the
 * mini player above the tabs opens Now Playing.
 */
import { recordingFor, type Day } from "@dh/core";
import { Heart, Pause, Play, Share2 } from "lucide-react-native";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { player, trackFor, usePlayer } from "@/audio/player";
import { useSaved } from "@/hooks/use-saved";
import { shareDay, shareShabad } from "@/hooks/use-share";
import { useRecordingAvailable } from "@/hooks/use-recording-available";
import { askForTimings } from "@/hooks/use-day";
import { useColors } from "@/hooks/use-theme";
import { cn } from "@/utils/cn";
import type { TrackKind } from "@/utils/player-store";

export function ListenRow({ day }: { day: Day }) {
  return (
    <View className="gap-2">
      <View className="flex-row gap-2">
        <ListenButton day={day} kind="recitation" />
        <ListenButton day={day} kind="katha" />
      </View>
      <TimingsNote day={day} />
    </View>
  );
}

export function DayActions({ day, random }: { day: Day; random: boolean }) {
  const colors = useColors();
  const saved = useSaved();
  const daySaved = saved.isDaySaved(day, random);
  return (
    <View className="-mr-2 flex-row">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={daySaved ? "Remove from Saved" : "Save"}
        onPress={() => saved.toggleDay(day, random)}
        className="size-10 items-center justify-center rounded-full active:bg-muted"
      >
        <Heart
          size={20}
          color={daySaved ? colors.primary : colors.foreground}
          fill={daySaved ? colors.primary : "none"}
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Share"
        onPress={() => (random ? shareShabad(day) : void shareDay(day))}
        className="size-10 items-center justify-center rounded-full active:bg-muted"
      >
        <Share2 size={20} color={colors.foreground} />
      </Pressable>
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
  // Disabled, saying so, when SGPC doesn't have this day's file (yet). A recording the day
  // carries was seen at SGPC by the poll, so it's there whatever an earlier check said.
  const available = useRecordingAvailable(audio.url);
  const missing = !day.audio[kind] && available === false && !active;

  const onPress = () => {
    if (active) return player.toggle();
    const track = trackFor(day, kind);
    if (track) player.open(track);
  };

  const on = active && playing;
  const PlayIcon = on ? Pause : Play;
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
        "min-w-0 flex-1 flex-row items-center gap-2 rounded-full border bg-background p-1 pr-3 active:bg-muted",
        active ? "border-primary" : "border-border",
        missing && "opacity-50",
      )}
    >
      <View
        className={cn(
          "size-9 items-center justify-center rounded-full",
          missing ? "bg-muted" : "bg-primary",
        )}
      >
        {on && starting ? (
          <ActivityIndicator size="small" color={colors.primaryForeground} />
        ) : (
          <PlayIcon size={16} color={missing ? colors.mutedForeground : colors.primaryForeground} />
        )}
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-sm font-semibold text-foreground">{label}</Text>
        {missing || audio.durationSec ? (
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {missing ? "Not available yet" : `${Math.round(audio.durationSec! / 60)} min`}
          </Text>
        ) : null}
      </View>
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
