/**
 * The seek bar: a plain track, no tick marks (they meant little to listeners;
 * the line or chapter list is the way to jump).
 *
 * While dragging, the thumb follows the finger and playback is left alone;
 * the seek happens once, on release.
 */
import { formatTime } from "@dh/core";
import type { Palette } from "@dh/tokens/colors";
import { useState } from "react";
import { Text, View, type GestureResponderEvent } from "react-native";

import { player, usePlayer } from "@/audio/player";

const THUMB = 14;

export function SeekBar({ colors }: { colors: Palette }) {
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
        accessibilityValue={{ text: `${formatTime(position)} of ${formatTime(duration)}` }}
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
          {formatTime(drag !== null ? drag * duration : position)}
        </Text>
        <Text style={{ color: colors.mutedForeground }} className="text-xs tabular-nums">
          −{formatTime(Math.max(0, duration - (drag !== null ? drag * duration : position)))}
        </Text>
      </View>
    </View>
  );
}
