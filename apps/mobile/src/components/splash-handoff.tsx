/**
 * The launch screen's last moment, played rather than cut (as kp-mono's app does).
 *
 * The native splash (app.json, expo-splash-screen) is a still image the OS draws before any
 * JavaScript runs, so it cannot move. This overlay is drawn to match it exactly: the same
 * white, the same badge at the same size and place, so hiding the native one under it is
 * invisible. Then the badge is pressed like a button and zooms through onto the app.
 *
 * Once per cold start: it lives in the root layout, which a return from the background
 * (a Hukamnama playing behind the lock screen) does not remount. With Reduce Motion on it
 * only fades, and so it does when the app opens on something other than Today: a link to a
 * line opens a native sheet, and the first run opens the welcome as a native modal, both of
 * which slide over this view, so the badge would play behind them. Reanimated, not Lottie:
 * the mark is already shapes, and a native dependency would cost a store release.
 *
 * The geometry is the splash PNG's (assets/images/splash-icon.png): the badge edge to edge,
 * shown at app.json's imageWidth. Change either and they part company on the first frame.
 */
import { usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { BrandMark } from "@/components/brand-mark";
import { hasBeenWelcomed } from "@/hooks/use-welcome";

/** app.json's splash: one white for both themes. */
const BACKGROUND = "#ffffff";
/** app.json's imageWidth. */
const SIZE = 120;

/*
 * About 0.8 s in all, and none of it holds the app back: everything under the overlay has
 * already mounted and loads on regardless, and touches pass through.
 */
const PRESS_AT = 50;
const ZOOM_AT = PRESS_AT + 430;
const ZOOM_FOR = 330;

export function SplashHandoff() {
  const pathname = usePathname();
  // How the app opened, read once: Today is '/', anything else is a link.
  const [quietStart] = useState(() => pathname !== "/" || !hasBeenWelcomed());
  const reduceMotion = useReducedMotion();
  const quiet = reduceMotion || quietStart;
  const [done, setDone] = useState(false);

  const press = useSharedValue(1);
  const zoom = useSharedValue(1);
  const fade = useSharedValue(1);

  useEffect(() => {
    function start() {
      if (quiet) {
        fade.value = withTiming(0, { duration: 200 });
      } else {
        press.value = withDelay(
          PRESS_AT,
          withSequence(
            withTiming(0.82, { duration: 150, easing: Easing.out(Easing.quad) }),
            withSpring(1, { damping: 9, stiffness: 260, mass: 0.6 }),
          ),
        );
        zoom.value = withDelay(
          ZOOM_AT,
          withTiming(7, { duration: ZOOM_FOR, easing: Easing.in(Easing.cubic) }),
        );
        fade.value = withDelay(
          ZOOM_AT + 60,
          withTiming(0, { duration: ZOOM_FOR - 60, easing: Easing.in(Easing.quad) }),
        );
      }
      // Gone, not just transparent: an invisible full-screen view still takes touches.
      return setTimeout(() => setDone(true), quiet ? 220 : ZOOM_AT + ZOOM_FOR + 20);
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    // Not from mount: the tab tree is built under this in the same moment, and an animation
    // timed from then runs while no frames are drawn (kp-mono saw the mark sit still and
    // vanish). Two frames later the tree is on screen.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        timer = start();
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [quiet, press, zoom, fade]);

  const screenStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const markStyle = useAnimatedStyle(() => ({
    transform: [{ scale: press.value * zoom.value }],
  }));

  if (done) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.screen, screenStyle]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Dark text on the white, whatever the theme: the root's `auto` gives white in Dark.
          Mounted after the root's, so it wins until this view goes. */}
      <StatusBar style="dark" />
      <Animated.View style={markStyle}>
        <BrandMark size={SIZE} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
});
