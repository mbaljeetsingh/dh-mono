/**
 * Now Playing (blueprint screens 6 and 7): full screen, always dark.
 *
 * Recitation: one big line at a time, the previous and next dimmed, or the
 * whole shabad with the lit line ("Line" / "Shabad"). Katha: the same stage,
 * with the line being explained. The line or chapter list is a sheet opened
 * from the button beside the transport; the seek bar has no tick marks.
 *
 * Always the dark palette, whatever the phone or the app is set to (AGENTS.md).
 * NativeWind classes follow Appearance, so colours here come from
 * `palettes.dark` as style props; classes are used for layout and type only.
 */
import { NUDGE_SECONDS, skipStops, skipTarget, type Day } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMMKVString } from "react-native-mmkv";
import {
  ChevronDown,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Share2,
  SkipBack,
  SkipForward,
} from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { player, playerStore, usePlayer } from "@/audio/player";
import { useTodayDate } from "@/hooks/use-day";
import { share } from "@/hooks/use-share";
import { longDate } from "@/utils/format-date";
import { mmkv } from "@/utils/storage";

import { KathaStage } from "./katha-stage";
import { LineStage } from "./line-stage";
import { SeekBar } from "./seek-bar";
import { ShabadStage } from "./shabad-stage";
import { StopListButton } from "./stop-list";

const c = palettes.dark;

/** Line or Shabad, as last left (blueprint screen 16: "Now Playing opens on"). */
const MODE_KEY = "dh:now-playing-mode";

export type StageMode = "line" | "shabad";

export function NowPlaying() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const track = usePlayer((s) => s.track);
  const trusted = usePlayer((s) => s.trusted);
  const verse = usePlayer((s) => s.verse);
  const [rawMode, setMode] = useMMKVString(MODE_KEY, mmkv);
  const mode: StageMode = rawMode === "shabad" ? "shabad" : "line";

  if (!track) {
    return (
      <View
        style={{ flex: 1, backgroundColor: c.background }}
        className="items-center justify-center"
      >
        <StatusBar style="light" />
        <Text style={{ color: c.mutedForeground }}>Nothing is playing.</Text>
      </View>
    );
  }

  const { day, kind } = track;
  const katha = kind === "katha";

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.background,
        paddingTop: insets.top + 8,
        paddingBottom: insets.bottom + 12,
      }}
    >
      <StatusBar style="light" />
      <View className="flex-row items-center gap-3 px-4">
        <Pressable
          accessibilityLabel="Close Now Playing"
          onPress={() => router.back()}
          hitSlop={10}
          className="size-10 items-center justify-center"
        >
          <ChevronDown size={24} color={c.foreground} />
        </Pressable>
        <View className="flex-1 items-center">
          {katha ? (
            <Text style={{ color: c.foreground }} className="text-base font-semibold">
              Katha · Sri Darbar Sahib
            </Text>
          ) : (
            <ModeToggle mode={mode} onChange={setMode} />
          )}
        </View>
        <Pressable
          accessibilityLabel="Share this moment"
          onPress={() =>
            share(
              day,
              { t: playerStore.getState().position, audio: katha ? "katha" : undefined },
              verse ?? undefined,
            )
          }
          hitSlop={10}
          className="size-10 items-center justify-center"
        >
          <Share2 size={22} color={c.foreground} />
        </Pressable>
      </View>

      <View className="flex-1">
        {!trusted ? (
          <Untimed day={day} katha={katha} />
        ) : katha ? (
          <KathaStage day={day} />
        ) : mode === "line" ? (
          <LineStage day={day} />
        ) : (
          <ShabadStage day={day} />
        )}
      </View>

      <View className="gap-3 px-6">
        <Caption day={day} katha={katha} />
        <SeekBar colors={c} />
        <View className="flex-row items-center justify-between">
          <StopListButton day={day} katha={katha} />
          <Transport trusted={trusted} />
          <View className="size-11" />
        </View>
      </View>
    </View>
  );
}

function ModeToggle({ mode, onChange }: { mode: StageMode; onChange: (m: StageMode) => void }) {
  return (
    <View
      className="flex-row rounded-full p-0.5"
      style={{ backgroundColor: c.muted }}
      accessibilityRole="tablist"
    >
      {(["line", "shabad"] as const).map((m) => (
        <Pressable
          key={m}
          accessibilityRole="tab"
          accessibilityState={{ selected: m === mode }}
          onPress={() => onChange(m)}
          className="rounded-full px-4 py-1.5"
          style={m === mode ? { backgroundColor: c.secondary } : undefined}
        >
          <Text
            style={{ color: m === mode ? c.foreground : c.mutedForeground }}
            className="text-sm font-semibold"
          >
            {m === "line" ? "Line" : "Shabad"}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** "Hukamnama · 2 December 2026" and "Line 6 of 11 · Ang 671". Tap for that day's page. */
function Caption({ day, katha }: { day: Day; katha: boolean }) {
  const verse = usePlayer((s) => s.verse);
  const router = useRouter();
  const today = useTodayDate();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Opens this day's Hukamnama"
      onPress={() => {
        // Back to the tabs first, so the day never stacks on another copy of itself.
        router.dismissAll();
        if (day.date === today) router.navigate("/");
        else router.push({ pathname: "/day/[date]", params: { date: day.date } });
      }}
      className="gap-0.5 active:opacity-70"
    >
      <View className="flex-row items-center gap-1">
        <Text style={{ color: c.foreground }} className="text-base font-semibold">
          {katha ? "Katha" : "Hukamnama"} · {longDate(day.date)}
        </Text>
        <ChevronRight size={18} color={c.mutedForeground} />
      </View>
      <Text style={{ color: c.mutedForeground }} className="text-xs">
        {verse === null ? "" : `Line ${verse + 1} of ${day.verses.length} · `}Ang {day.shabad.ang} ·{" "}
        {day.shabad.raag.english}
      </Text>
    </Pressable>
  );
}

/**
 * The web's rule (@dh/core's skipTarget): a line either way in the recitation, a chapter in
 * the Katha; "previous" from the first line goes to the very start. A recording whose
 * timings don't fit the file, or that has none: 15 s either way.
 */
function Transport({ trusted }: { trusted: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const track = usePlayer((s) => s.track);
  const starts = trusted && track ? skipStops(track.audio) : [];
  const byLine = starts.length > 0;
  const katha = track?.kind === "katha";
  const Back = byLine ? SkipBack : RotateCcw;
  const Toggle = playing ? Pause : Play;
  const Forward = byLine ? SkipForward : RotateCw;

  const skip = (direction: 1 | -1) => {
    const { position } = playerStore.getState();
    if (!byLine) return player.seek(position + direction * NUDGE_SECONDS);
    const t = skipTarget(starts, position, direction);
    if (t !== null) player.seek(t);
  };
  const back = () => skip(-1);
  const on = () => skip(1);

  return (
    <View className="flex-row items-center justify-center gap-8 pt-1">
      <Pressable
        accessibilityLabel={
          byLine ? (katha ? "Previous chapter" : "Previous line") : "Back 15 seconds"
        }
        onPress={back}
        hitSlop={12}
      >
        <Back size={26} color={c.foreground} />
      </Pressable>
      <Pressable
        accessibilityLabel={playing ? "Pause" : "Play"}
        onPress={player.toggle}
        className="size-16 items-center justify-center rounded-full"
        style={{ backgroundColor: c.foreground }}
      >
        <Toggle size={26} color={c.background} />
      </Pressable>
      <Pressable
        accessibilityLabel={byLine ? (katha ? "Next chapter" : "Next line") : "Forward 15 seconds"}
        onPress={on}
        hitSlop={12}
      >
        <Forward size={26} color={c.foreground} />
      </Pressable>
    </View>
  );
}

/** No timings for this file (yet), or they don't fit it: say so, rather than light the wrong line. */
function Untimed({ day, katha }: { day: Day; katha: boolean }) {
  const audio = usePlayer((s) => s.track?.audio);
  const hasTimings = !!(audio?.lines?.length || audio?.chapters?.length);
  const lastModified = usePlayer((s) => s.lastModified);
  return (
    <View className="flex-1 justify-center gap-4 px-8">
      <Text
        style={{ color: c.verse }}
        className="text-center font-gurmukhi-bold text-2xl leading-10"
      >
        {day.verses[1]?.gurmukhi ?? day.verses[0]!.gurmukhi}
      </Text>
      <Text style={{ color: c.mutedForeground }} className="text-center text-sm">
        {lastModified === undefined
          ? "Checking the recording…"
          : !hasTimings
            ? `${katha ? "Following the Katha line by line" : "Read-along"} isn't ready for this recording yet. The audio plays as usual.`
            : lastModified === null
              ? "Couldn't check which recording is at the link, so lines won't light. The audio plays as usual."
              : "SGPC has put this recording up again since its timings were made, so lines won't light. The audio plays as usual."}
      </Text>
    </View>
  );
}
