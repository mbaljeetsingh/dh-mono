/**
 * Above the Ang page: play the day's recitation or Katha, save the day, share. The buttons
 * look as they do on the website (apps/web/src/components/listen.tsx).
 *
 * Playing stays on this page, so the lines light where they are read; the
 * mini player above the tabs opens Now Playing.
 *
 * On a saved day each button also carries its download (DownloadControl): ↓ to keep that
 * recording on the phone, ✓ once it's here. A Saved card shows the same buttons, smaller.
 */
import { recordingFor, type Day } from "@dh/core";
import { Heart, Pause, Play, Share2 } from "lucide-react-native";
import { useEffect } from "react";
import { useMMKVBoolean } from "react-native-mmkv";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { player, trackFor, usePlayer } from "@/audio/player";
import { DownloadControl, downloadNote } from "@/components/download-control";
import { DOWNLOAD_TIP_KEY, useDownloadView } from "@/hooks/use-downloads";
import { useSaved } from "@/hooks/use-saved";
import { shareDay, shareShabad } from "@/hooks/use-share";
import { useRecordingAvailable } from "@/hooks/use-recording-available";
import { askForTimings } from "@/hooks/use-day";
import { useColors } from "@/hooks/use-theme";
import { cn } from "@/utils/cn";
import { mmkv } from "@/utils/storage";
import type { TrackKind } from "@/utils/player-store";

/** Days the download tip was shown on this session, so it stays put once marked seen. */
const tipDays = new Set<string>();

export function ListenRow({ day }: { day: Day }) {
  const saved = useSaved().isDaySaved(day);
  const [tipSeen] = useMMKVBoolean(DOWNLOAD_TIP_KEY, mmkv);
  // Shown once, the first time a day is saved: marked seen at once, and kept on screen for
  // that day while the app is open.
  const tip = saved && (!tipSeen || tipDays.has(day.date));
  useEffect(() => {
    if (!saved || tipSeen) return;
    tipDays.add(day.date);
    mmkv.set(DOWNLOAD_TIP_KEY, true);
  }, [saved, tipSeen, day.date]);
  return (
    <View className="gap-2">
      <View className="flex-row gap-2">
        <ListenButton day={day} kind="recitation" saved={saved} />
        <ListenButton day={day} kind="katha" saved={saved} />
      </View>
      {tip ? (
        <Text className="text-xs text-subtle-foreground">
          Saved. Tap ↓ on a recording to keep it on this phone.
        </Text>
      ) : null}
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
  const view = useDownloadView(day.date, kind);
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
