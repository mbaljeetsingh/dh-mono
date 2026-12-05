/**
 * Turning the day with a sideways swipe, like the page of an Ang: right for the day before,
 * left for the day after. Only a clearly sideways drag counts, so scrolling the shabad up and
 * down is never taken for a swipe. The page follows the finger and slides out, and the new
 * day slides in from the other side.
 *
 * React Native's PanResponder rather than Gesture Handler: the app has no gesture root, and
 * this is the only gesture it needs.
 */
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, PanResponder, useWindowDimensions } from "react-native";

/** How far a drag must go to turn the day. */
const TURN_PX = 70;

/** A drag from this close to the left edge is iOS's swipe back, not a turn. */
const EDGE_PX = 30;

/** Ease-out (quadratic), as a curve: `Easing.out(Easing.quad)`. */
const EASE_OUT = Easing.bezier(0.25, 0.46, 0.45, 0.94);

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
  const busy = useRef(false);

  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        !busy.current &&
        g.x0 > EDGE_PX &&
        Math.abs(g.dx) > 18 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 2,
      // Once the page is turning, the shabad's scroll can't take the touch back.
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        const ends = latest.current;
        // Resist at the ends: there's no day to turn to.
        const blocked = (g.dx > 0 && !ends.onPrevious) || (g.dx < 0 && !ends.onNext);
        x.setValue(blocked ? g.dx / 5 : g.dx);
      },
      onPanResponderRelease: (_e, g) => {
        const ends = latest.current;
        const turn = g.dx > TURN_PX ? ends.onPrevious : g.dx < -TURN_PX ? ends.onNext : null;
        if (!turn) {
          Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
          return;
        }
        const side = g.dx > 0 ? 1 : -1;
        busy.current = true;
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
          }).start(() => (busy.current = false));
        });
      },
      onPanResponderTerminate: () =>
        Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    }),
  );

  /** A small slide to one side and back: shows, once, that the page can be swiped. */
  const nudge = () =>
    Animated.sequence([
      Animated.timing(x, { toValue: 36, duration: 260, useNativeDriver: true }),
      Animated.spring(x, { toValue: 0, useNativeDriver: true }),
    ]).start();

  return { panHandlers: responder.panHandlers, style: { transform: [{ translateX: x }] }, nudge };
}
