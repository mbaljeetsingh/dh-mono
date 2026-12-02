/**
 * Now Playing (blueprint screens 6 and 7): full screen, always dark.
 *
 * Recitation: one big line at a time, the previous and next dimmed, or the
 * whole shabad with the lit line ("Line" / "Shabad"). Katha: the line being
 * explained ("Now explaining") and the chapter list.
 *
 * Always the dark palette, whatever the phone or the app is set to (AGENTS.md).
 * NativeWind classes follow Appearance, so colours here come from
 * `palettes.dark` as style props; classes are used for layout and type only.
 */
import type { Day } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMMKVString } from "react-native-mmkv";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { player, playerStore, usePlayer } from "@/audio/player";
import { Icon } from "@/components/icon";
import { openShareMenu } from "@/hooks/use-share";
import { longDate } from "@/utils/format-date";
import { nextLineStart, previousLineStart, tickFractions } from "@/utils/timeline";
import { mmkv } from "@/utils/storage";

import { KathaPanel } from "./katha-panel";
import { LineStage } from "./line-stage";
import { SeekBar } from "./seek-bar";
import { ShabadStage } from "./shabad-stage";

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

  const { day, kind, audio } = track;
  const katha = kind === "katha";
  const ticks = trusted
    ? tickFractions(
        katha
          ? (audio.chapters ?? []).map((ch) => ch.start)
          : (audio.lines ?? []).map((l) => l.start),
        audio.durationSec ?? 0,
      )
    : [];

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
          <Icon sf="chevron.down" md="keyboard_arrow_down" color={c.foreground} />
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
          accessibilityLabel={verse === null ? "Share the Hukamnama" : "Share this line"}
          onPress={() => openShareMenu(day, { verse: verse ?? undefined })}
          hitSlop={10}
          className="size-10 items-center justify-center"
        >
          <Icon sf="square.and.arrow.up" md="share" color={c.foreground} />
        </Pressable>
      </View>

      <View className="flex-1">
        {katha ? (
          <KathaPanel day={day} />
        ) : !trusted ? (
          <Untimed day={day} />
        ) : mode === "line" ? (
          <LineStage day={day} />
        ) : (
          <ShabadStage day={day} />
        )}
      </View>

      <View className="gap-3 px-6">
        <Caption day={day} katha={katha} />
        <SeekBar ticks={ticks} colors={c} />
        <Transport katha={katha} trusted={trusted} />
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

/** "Hukamnama · 2 December 2026" and "Line 6 of 11 · Ang 671". */
function Caption({ day, katha }: { day: Day; katha: boolean }) {
  const verse = usePlayer((s) => s.verse);
  return (
    <View className="gap-0.5">
      <Text style={{ color: c.foreground }} className="text-base font-semibold">
        {katha ? "Katha" : "Hukamnama"} · {longDate(day.date)}
      </Text>
      <Text style={{ color: c.mutedForeground }} className="text-xs">
        {verse === null ? "" : `Line ${verse + 1} of ${day.verses.length} · `}Ang {day.shabad.ang} ·{" "}
        {day.shabad.raag.english}
      </Text>
    </View>
  );
}

/**
 * Recitation: skip a line either way. Katha, or a recitation whose timings
 * don't fit the file: 15 s back, 30 s on, as podcasts do.
 */
function Transport({ katha, trusted }: { katha: boolean; trusted: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const byLine = !katha && trusted;

  const back = () => {
    const s = playerStore.getState();
    const lines = s.track?.audio.lines;
    if (byLine && lines) {
      const t = previousLineStart(lines, s.position);
      if (t !== null) return player.seek(t);
    }
    player.seek(s.position - 15);
  };
  const on = () => {
    const s = playerStore.getState();
    const lines = s.track?.audio.lines;
    if (byLine && lines) {
      const t = nextLineStart(lines, s.position);
      if (t !== null) return player.seek(t);
    }
    player.seek(s.position + 30);
  };

  return (
    <View className="flex-row items-center justify-center gap-10 pt-1">
      <Pressable
        accessibilityLabel={byLine ? "Previous line" : "Back 15 seconds"}
        onPress={back}
        hitSlop={12}
      >
        <Icon
          sf={byLine ? "backward.end.fill" : "gobackward.15"}
          md={byLine ? "skip_previous" : "replay"}
          size={28}
          color={c.foreground}
        />
      </Pressable>
      <Pressable
        accessibilityLabel={playing ? "Pause" : "Play"}
        onPress={player.toggle}
        className="size-16 items-center justify-center rounded-full"
        style={{ backgroundColor: c.foreground }}
      >
        <Icon
          sf={playing ? "pause.fill" : "play.fill"}
          md={playing ? "pause" : "play_arrow"}
          size={28}
          color={c.background}
        />
      </Pressable>
      <Pressable
        accessibilityLabel={byLine ? "Next line" : "Forward 30 seconds"}
        onPress={on}
        hitSlop={12}
      >
        <Icon
          sf={byLine ? "forward.end.fill" : "goforward.30"}
          md={byLine ? "skip_next" : "forward_30"}
          size={28}
          color={c.foreground}
        />
      </Pressable>
    </View>
  );
}

/** Timings that don't fit the file: say so, rather than light the wrong line. */
function Untimed({ day }: { day: Day }) {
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
        {lastModified === null
          ? "Couldn't check which recording is at the link, so lines won't light. The audio plays as it is."
          : lastModified
            ? "SGPC's file has changed since this day's line timings were made, so lines won't light. The audio plays as it is."
            : "Checking the recording…"}
      </Text>
    </View>
  );
}
