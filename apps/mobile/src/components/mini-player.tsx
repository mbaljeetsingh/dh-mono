/**
 * The one transport, above the tabs, so playback carries on while switching
 * between them. Tap it for Now Playing.
 *
 * On iOS 26 it rides in the tab bar's own accessory slot, which draws its own
 * blurred capsule, so it paints no background there. Elsewhere (Android, iOS
 * before 26) the slot doesn't exist and it floats as a card (kp-mono's
 * MiniPlayer.tsx, where a TestFlight tester on iOS 18 had no transport at all).
 */
import { useRouter } from "expo-router";
import { Pause, Play } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, Text, View } from "react-native";

import { player, trackFor, usePlayer } from "@/audio/player";
import { useHeldDay, useToday, useTurnedDate } from "@/hooks/use-day";
import { useColors } from "@/hooks/use-theme";
import { longDate, shortDate } from "@/utils/format-date";

/** iOS 26 and later: the tab bar has a bottom accessory to hold the player. */
export const HAS_TAB_ACCESSORY =
  Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 26;

export function MiniPlayer({ floating = false }: { floating?: boolean }) {
  const colors = useColors();
  const router = useRouter();
  const today = useToday();
  // With nothing playing it offers the day on screen: Today's, or the one swiped to there
  // (and nothing else while that one loads, so play never starts a day not on screen).
  const turnedDate = useTurnedDate();
  const turned = useHeldDay(turnedDate ?? undefined);
  const offered = turnedDate ? turned : today;
  const offer = offered ? trackFor(offered, "recitation") : null;
  const track = usePlayer((s) => s.track);
  const playing = usePlayer((s) => s.playing);
  const verse = usePlayer((s) => s.verse);

  const line = track && verse !== null ? track.day.verses[verse]?.gurmukhi : undefined;
  const what = track?.kind === "katha" ? "Katha" : "Hukamnama";

  const onPlay = () => {
    if (track) return player.toggle();
    if (offer) player.open(offer);
  };

  return (
    <View className={floating ? "h-14 justify-center" : "flex-1 justify-center"}>
      <View className="flex-row items-center gap-3 pl-4 pr-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Now Playing"
          disabled={!track}
          onPress={() => router.push("/now-playing")}
          className="min-w-0 flex-1"
        >
          <Text
            numberOfLines={1}
            className={
              line
                ? "font-gurmukhi-bold text-[15px] text-foreground"
                : "text-sm font-semibold text-foreground"
            }
          >
            {line ??
              (track
                ? `${what} · ${shortDate(track.day.date)}`
                : turned
                  ? `Hukamnama · ${shortDate(turned.date)}`
                  : "Today's Hukamnama")}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {/* Which day's recording: it keeps playing while other days are opened. */}
            {track && !line
              ? "Sri Darbar Sahib, Amritsar"
              : track
                ? `${what} · ${
                    track.day.date === today.date
                      ? "Today"
                      : track.day.date.slice(0, 4) === today.date.slice(0, 4)
                        ? shortDate(track.day.date)
                        : longDate(track.day.date)
                  }`
                : "Listen to the recitation from Sri Darbar Sahib"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? "Pause" : "Play"}
          onPress={onPlay}
          disabled={!track && !offer}
          hitSlop={6}
          className="size-10 items-center justify-center rounded-full active:bg-muted"
        >
          {playing ? (
            <Pause size={22} color={colors.foreground} />
          ) : (
            <Play size={22} color={colors.foreground} />
          )}
        </Pressable>
      </View>
      {track ? <Progress /> : null}
    </View>
  );
}

/** A hairline of progress, inset from the capsule's rounded ends. Its own component: it reads position. */
function Progress() {
  const pct = usePlayer((s) =>
    s.duration > 0 ? Math.min(100, (s.position / s.duration) * 100) : 0,
  );
  return (
    <View className="absolute bottom-0.5 left-5 right-5 h-0.5 overflow-hidden rounded-full bg-secondary">
      <View className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
    </View>
  );
}

/**
 * A card floating `bottom` points above the foot of the window: over the tabs where
 * there is no slot, and on a day opened over them, which covers their player. Hidden while the keyboard is up, so it never covers a field.
 */
export function FloatingMiniPlayer({ bottom }: { bottom: number }) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  if (keyboardOpen) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 8, right: 8, bottom }}>
      <View className="overflow-hidden rounded-2xl border border-border bg-card">
        <MiniPlayer floating />
      </View>
    </View>
  );
}
