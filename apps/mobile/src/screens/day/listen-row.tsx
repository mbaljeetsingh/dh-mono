/**
 * Above the Ang page: play the day's recitation or Katha, save the day, share. The buttons
 * look as they do on the website (apps/web/src/components/listen.tsx).
 *
 * Playing stays on this page, so the lines light where they are read; the
 * mini player above the tabs opens Now Playing.
 */
import type { Day } from "@dh/core";
import { Heart, Share2 } from "lucide-react-native";
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";

import { useStore } from "zustand";

import { downloadsStore } from "@/audio/downloads";
import { usePlayer } from "@/audio/player";
import { ListenButton } from "@/components/listen-button";
import { savedByDownload } from "@/hooks/use-downloads";
import { useSaved } from "@/hooks/use-saved";
import { shareDay, shareShabad } from "@/hooks/use-share";
import { askForTimings } from "@/hooks/use-day";
import { useColors } from "@/hooks/use-theme";
import { dayUsage } from "@/utils/downloads";

export function ListenRow({ day }: { day: Day }) {
  const saved = useSaved().isDaySaved(day);
  // ↓ saved the day as well: said while that download is coming or kept, so the filled
  // heart isn't a surprise. Forgotten once the day is un-saved.
  const downloading = useStore(downloadsStore, (s) => dayUsage(s, day.date).any);
  useEffect(() => {
    if (!saved) savedByDownload.delete(day.date);
  }, [saved, day.date]);
  const note = saved && downloading && savedByDownload.has(day.date);
  return (
    <View className="gap-2">
      <View className="flex-row gap-2">
        <ListenButton day={day} kind="recitation" />
        <ListenButton day={day} kind="katha" />
      </View>
      {note ? (
        <Text className="text-xs text-subtle-foreground">
          Saved, so it stays on this phone. Un-saving the day removes its downloads.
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

/**
 * Said plainly when this day's audio is playing without lit lines: either no
 * timings exist yet (today's, minutes after SGPC put it up, or a past day nobody has
 * opened: they're asked for, and light here when they arrive, hooks/use-timings-watch.ts),
 * or they were made from a different file (SGPC sometimes uploads a day's file again).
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
        ? "Read-along for this recording is being prepared; lines will light here as soon as it's ready. The audio plays as usual."
        : "Chapters for this Katha are being prepared; they'll appear here as soon as they're ready. The audio plays as usual.";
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
