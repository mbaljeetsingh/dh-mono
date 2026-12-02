/**
 * The seek bar, with a tick at each line start (recitation) or chapter
 * (Katha), so the shape of the reading is visible at a glance and a drag can
 * land on a line.
 *
 * While dragging, the thumb follows the finger and playback is left alone;
 * the seek happens once, on release.
 */
import type { Palette } from "@dh/tokens/colors";
import { useState } from "react";
import { Text, View, type GestureResponderEvent } from "react-native";

import { player, usePlayer } from "@/audio/player";
import { clock } from "@/utils/timeline";

const THUMB = 14;

export function SeekBar({ ticks, colors }: { ticks: number[]; colors: Palette }) {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);

  const fraction = drag ?? (duration > 0 ? Math.min(1, position / duration) : 0);
  const at = (e: GestureResponderEvent) =>
    width > 0 ? Math.min(1, Math.max(0, e.nativeEvent.locationX / width)) : 0;

  return (
    <View className="gap-1.5">
      <View
        accessibilityRole="adjustable"
        accessibilityLabel="Position"
        accessibilityValue={{ text: `${clock(position)} of ${clock(duration)}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          player.seek(position + (e.nativeEvent.actionName === "increment" ? 15 : -15))
        }
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => duration > 0}
        onMoveShouldSetResponder={() => duration > 0}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => setDrag(at(e))}
        onResponderMove={(e) => setDrag(at(e))}
        onResponderRelease={(e) => {
          player.seek(at(e) * duration);
          setDrag(null);
        }}
        onResponderTerminate={() => setDrag(null)}
        style={{ height: 28, justifyContent: "center" }}
      >
        <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.secondary }}>
          <View
            style={{
              width: `${fraction * 100}%`,
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.primary,
            }}
          />
        </View>
        {ticks.map((t, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: "absolute",
              left: `${t * 100}%`,
              top: 9,
              width: 1.5,
              height: 10,
              marginLeft: -0.75,
              backgroundColor: colors.highlight,
              opacity: 0.8,
            }}
          />
        ))}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: fraction * width - THUMB / 2,
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            backgroundColor: colors.foreground,
          }}
        />
      </View>
      <View className="flex-row justify-between">
        <Text style={{ color: colors.mutedForeground }} className="text-xs tabular-nums">
          {clock(drag !== null ? drag * duration : position)}
        </Text>
        <Text style={{ color: colors.mutedForeground }} className="text-xs tabular-nums">
          −{clock(Math.max(0, duration - (drag !== null ? drag * duration : position)))}
        </Text>
      </View>
    </View>
  );
}
