/**
 * The Ang page's shape while a day loads, as on the web: a day opened for the first time
 * comes from the server (about a second, more for a past day nobody has opened), and a
 * lone spinner on an empty screen read as a stall.
 */
import { useEffect, useState } from "react";
import { Animated, View } from "react-native";

const LINES = [92, 78, 88, 70, 84, 64, 90, 74];

export function AngSkeleton() {
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.5, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      accessible
      accessibilityLabel="Loading the Hukamnama"
      style={{ opacity: pulse }}
      className="w-full items-center gap-3 px-6 pt-6"
    >
      <View className="mb-2 h-3.5 w-40 rounded bg-muted" />
      {LINES.map((w, i) => (
        <View key={i} className="w-full items-center gap-2 py-2">
          <View className="h-6 rounded bg-muted" style={{ width: `${w}%` }} />
          <View className="h-3 rounded bg-muted" style={{ width: `${w - 14}%`, opacity: 0.7 }} />
        </View>
      ))}
    </Animated.View>
  );
}
