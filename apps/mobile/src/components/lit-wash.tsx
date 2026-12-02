/**
 * The read-along highlight behind a line: kp-mono's ReadAlongLine look (a
 * blue wash fading to the right, an amber edge on the left), so the two apps
 * light a line the same way.
 *
 * Only this layer's opacity moves. React Native can't transition a gradient,
 * and fading a layer behind the text means lighting a line never shifts the
 * words beside it. 220 ms reads as one movement from line to line without
 * still fading when the next line is sung (kp-mono found an instant switch
 * reads as a glitch on sparse timings).
 */
import { LinearGradient } from "expo-linear-gradient";
import Animated, { useAnimatedStyle, useDerivedValue, withTiming } from "react-native-reanimated";

import type { Palette } from "@dh/tokens/colors";

const FADE_MS = 220;

export function LitWash({ lit, colors }: { lit: boolean; colors: Palette }) {
  // Derived on the UI thread: the 10 Hz position updates never reach this.
  const progress = useDerivedValue(() => withTiming(lit ? 1 : 0, { duration: FADE_MS }));
  const style = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          overflow: "hidden",
          borderTopRightRadius: 6,
          borderBottomRightRadius: 6,
          borderLeftWidth: 2,
          borderLeftColor: colors.highlight,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={[colors.verseActiveFrom, colors.verseActiveTo]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ flex: 1 }}
      />
    </Animated.View>
  );
}
