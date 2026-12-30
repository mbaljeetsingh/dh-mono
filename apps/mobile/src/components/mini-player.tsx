/**
 * The one transport, above the tabs, so playback carries on while switching
 * between them. Tap it for Now Playing.
 *
 * On iOS 26 it rides in the tab bar's own accessory slot, which draws its own
 * blurred capsule, so it paints no background there. Elsewhere (Android, iOS
 * before 26) the slot doesn't exist and it floats as a card (kp-mono's
 * MiniPlayer.tsx, where a TestFlight tester on iOS 18 had no transport at all).
 */
import { amritsarDate, timeLeft } from "@dh/core";
import { useRouter } from "expo-router";
import { Pause, Play } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Platform, Pressable, Text, View } from "react-native";

import { useListened } from "@/audio/listened";
import { player, trackFor, usePlayer } from "@/audio/player";
import { useHeldDay, useToday, useTurnedDate } from "@/hooks/use-day";
import { useColors } from "@/hooks/use-theme";
import { titleDate } from "@/utils/format-date";
import { nextUp } from "@/utils/next-up";
import { isIdle } from "@/utils/player-store";

/** iOS 26 and later: the tab bar has a bottom accessory to hold the player. */
export const HAS_TAB_ACCESSORY =
  Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) >= 26;

export function MiniPlayer({ floating = false }: { floating?: boolean }) {
  const colors = useColors();
  const router = useRouter();
  const today = useToday();
  const loaded = usePlayer((s) => s.track);
  // A Hukamnama heard to its end is done with: a Katha that's waiting takes its place.
  const idle = usePlayer(isIdle);
  const playing = usePlayer((s) => s.playing);
  const starting = usePlayer((s) => s.starting);
  const failed = usePlayer((s) => s.failed);
  const verse = usePlayer((s) => s.verse);

  // With nothing playing it offers the day on screen: Today's, or the one swiped to there
  // (and nothing else while that one loads, so play never starts a day not on screen). On
  // Today it may be a Katha to carry on instead (nextUp), once its day is on the phone.
  const turnedDate = useTurnedDate();
  const turned = useHeldDay(turnedDate ?? undefined);
  const place = useListened((s) => (!idle || turnedDate ? null : nextUp(today.date, s)));
  const kathaDay = useHeldDay(place?.date);
  const carryOn = place && kathaDay ? place : null;
  const track = carryOn ? null : loaded;
  const offered = carryOn ? kathaDay : turnedDate ? turned : today;

  const line = track && verse !== null ? track.day.verses[verse]?.gurmukhi : undefined;
  const what = track?.kind === "katha" ? "Katha" : "Hukamnama";
  // By Amritsar's date: until the new day is here, the newest on the phone is an older one.
  const now = amritsarDate(new Date());
  const which = (date: string) => (date === now ? "Today" : titleDate(date, today.date));

  const [title, detail] = track
    ? failed
      ? ["The recording couldn't be loaded.", `${what} · ${which(track.day.date)}`]
      : line
        ? // Which day's recording: it keeps playing while other days are opened.
          [line, `${what} · ${which(track.day.date)}`]
        : [`${what} · ${titleDate(track.day.date, today.date)}`, "Sri Darbar Sahib, Amritsar"]
    : carryOn
      ? ["Continue Katha", `${which(carryOn.date)} · ${timeLeft(carryOn)}`]
      : [
          !offered || offered.date === now
            ? "Today's Hukamnama"
            : `Hukamnama · ${titleDate(offered.date, today.date)}`,
          "Listen to the recitation from Sri Darbar Sahib",
        ];

  const onPlay = () => {
    if (track) return player.toggle();
    const offer = offered && trackFor(offered, carryOn ? "katha" : "recitation");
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
              line && !failed
                ? "font-gurmukhi-bold text-[15px] text-foreground"
                : "text-sm font-semibold text-foreground"
            }
          >
            {title}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {detail}
          </Text>
        </Pressable>
        {failed ? (
          <Pressable
            accessibilityRole="button"
            // Said here too: Android would go on calling it Pause, the button it takes over from.
            accessibilityLabel="Try again"
            onPress={player.play}
            hitSlop={6}
            className="h-9 justify-center rounded-full bg-primary px-4 active:opacity-80"
          >
            <Text className="text-sm font-semibold text-primary-foreground">Try again</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? "Pause" : "Play"}
            onPress={onPlay}
            disabled={!track && !offered}
            hitSlop={6}
            className="size-10 items-center justify-center rounded-full active:bg-muted"
          >
            {starting ? (
              <ActivityIndicator size="small" color={colors.foreground} />
            ) : playing ? (
              <Pause size={22} color={colors.foreground} />
            ) : (
              <Play size={22} color={colors.foreground} />
            )}
          </Pressable>
        )}
      </View>
      {track && !failed ? <Progress /> : null}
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
