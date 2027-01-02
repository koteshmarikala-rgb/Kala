import { useLayoutEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Platform, useWindowDimensions } from 'react-native';

const NATIVE = Platform.OS !== 'web';
/** Slides sideways from one thing to the next, by finger or by button. Spread `hand` where the finger may slide, and move the page by `x`. */
export function useSlide(now: string, before: string | undefined, after: string | undefined, onShow: (id: string) => void) {
  const { width } = useWindowDimensions(), x = useRef(new Animated.Value(0)).current, from = useRef(0), busy = useRef(false), latest = useRef({ before, after, onShow, width });
  latest.current = { before, after, onShow, width };
  // The new one comes in from the side that the old one made room on.
  useLayoutEffect(() => {
    if (from.current) x.setValue(from.current * latest.current.width);
    from.current = 0; busy.current = false;
    Animated.spring(x, { toValue: 0, bounciness: 0, speed: 20, useNativeDriver: NATIVE }).start();
  }, [now, x]);
  return useMemo(() => {
    const back = () => { Animated.spring(x, { toValue: 0, bounciness: 0, useNativeDriver: NATIVE }).start(); };
    const go = async (by: number) => {
      const { before: b, after: a, onShow: show, width: wide } = latest.current, to = by > 0 ? a : b;
      if (busy.current) return;
      if (!to) return back();
      busy.current = true;
      if (await AccessibilityInfo.isReduceMotionEnabled().catch(() => false)) return show(to);
      Animated.timing(x, { toValue: -by * wide, duration: 160, useNativeDriver: NATIVE }).start(() => { from.current = by; show(to); });
    };
    const end = (dx: number, vx: number) => { if (Math.abs(dx) > 70 || (Math.abs(vx) > 0.4 && Math.abs(dx) > 20)) go(dx < 0 ? 1 : -1); else back(); };
    const hand = PanResponder.create({
      // Before whatever is underneath, so that a slide isn't taken for a tap. Up and down stay with the page.
      onMoveShouldSetPanResponderCapture: (_, g) => !busy.current && Math.abs(g.dx) > 12 && Math.abs(g.dx) > 1.5 * Math.abs(g.dy),
      // At either end it gives a little, and comes back.
      onPanResponderMove: (_, g) => { const { before: b, after: a } = latest.current; x.setValue((g.dx < 0 ? a : b) ? g.dx : g.dx / 4); },
      onPanResponderRelease: (_, g) => end(g.dx, g.vx), onPanResponderTerminate: back, onPanResponderTerminationRequest: () => false,
    }).panHandlers;
    return { x, hand, go };
  }, [x]);
}
