/**
 * Turning the day with a sideways swipe, like the page of an Ang: right for the day before,
 * left for the day after. Only a clearly sideways drag counts, so scrolling the shabad up and
 * down is never taken for a swipe. The page follows the finger and slides out, and the new
 * day slides in from the other side.
 *
 * Gesture Handler's pan, not React Native's PanResponder: on iOS the page's ScrollView takes
 * every drag for itself, so a PanResponder over it never saw a sideways one (the first build
 * of this showed the hint and turned nothing). A native pan runs beside the scroll: it starts
 * on a sideways drag and gives way to an up-and-down one.
 */
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, useWindowDimensions } from "react-native";
import { usePanGesture } from "react-native-gesture-handler";

/** How far a drag must go to turn the day. */
const TURN_PX = 70;

/** A drag from this close to the left edge is iOS's swipe back, not a turn. */
const EDGE_PX = 30;

/** Ease-out (quadratic), as a curve: `Easing.out(Easing.quad)`. */
const EASE_OUT = Easing.bezier(0.25, 0.46, 0.45, 0.94);

/** How long after a swipe ends a tap is still taken as its lift. */
const AFTER_SWIPE_MS = 300;

/** A swipe is under way; or, once it ends, when it ended. */
let swiping = false;
let endedAt = 0;

/**
 * A swipe is under way or just ended: the line under the finger reads its lift as a tap too
 * (the swipe and the line each see the touch, in either order), so a line opens only if
 * this is false.
 */
export function justSwiped(): boolean {
  return swiping || Date.now() - endedAt < AFTER_SWIPE_MS;
}

export function useDaySwipe({
  onPrevious,
  onNext,
}: {
  /** Null when there is no day before (2002-01-01). */
  onPrevious: (() => void) | null;
  /** Null on the newest day. */
  onNext: (() => void) | null;
}) {
  const { width } = useWindowDimensions();
  const [x] = useState(() => new Animated.Value(0));
  // What the gesture reads when it moves and ends: the latest of each.
  const latest = useRef({ onPrevious, onNext, width });
  useEffect(() => {
    latest.current = { onPrevious, onNext, width };
  });

  // A page sliding out or in: a second flick waits for it, so it turns from the new day.
  // State, so the pan is off meanwhile and a drag scrolls the page as usual.
  const [busy, setBusy] = useState(false);

  const settle = () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();

  const gesture = usePanGesture({
    runOnJS: true,
    enabled: !busy,
    // Not from the left edge, which is iOS's swipe back on a day opened from the Calendar.
    hitSlop: { left: -EDGE_PX },
    // Sideways: 20 points across before 24 up or down.
    activeOffsetX: [-20, 20],
    failOffsetY: [-24, 24],
    onActivate: () => {
      swiping = true;
    },
    onUpdate: (e) => {
      const ends = latest.current;
      // Resist at the ends: there's no day to turn to.
      const dx = e.translationX;
      const blocked = (dx > 0 && !ends.onPrevious) || (dx < 0 && !ends.onNext);
      x.setValue(blocked ? dx / 5 : dx);
    },
    onDeactivate: (e) => {
      swiping = false;
      endedAt = Date.now();
      const ends = latest.current;
      const dx = e.canceled ? 0 : e.translationX;
      const turn = dx > TURN_PX ? ends.onPrevious : dx < -TURN_PX ? ends.onNext : null;
      if (!turn) return settle();
      const side = dx > 0 ? 1 : -1;
      setBusy(true);
      Animated.timing(x, {
        toValue: side * ends.width,
        duration: 160,
        easing: EASE_OUT,
        useNativeDriver: true,
      }).start(() => {
        turn();
        x.setValue(-side * ends.width * 0.35);
        Animated.timing(x, {
          toValue: 0,
          duration: 200,
          easing: EASE_OUT,
          useNativeDriver: true,
        }).start(() => setBusy(false));
      });
    },
  });

  /** A small slide to one side and back: shows, once, that the page can be swiped. */
  const nudge = () =>
    Animated.sequence([
      Animated.timing(x, { toValue: 36, duration: 260, useNativeDriver: true }),
      Animated.spring(x, { toValue: 0, useNativeDriver: true }),
    ]).start();

  return { gesture, style: { transform: [{ translateX: x }] }, nudge };
}
