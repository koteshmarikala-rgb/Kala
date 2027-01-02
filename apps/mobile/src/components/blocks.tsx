import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Svg, { Circle, Path } from 'react-native-svg';
import { HUES, type Hue } from '../theme';

/** Shapes cut from the logo's own letters. The eye and the ring have a middle in a second colour. */
const CUTS = {
  quarter: 'M0 100V0A100 100 0 0 1 100 100Z', corner: 'M0 0H100C100 55 70 100 0 100Z', beam: 'M38 0H62L100 100H0Z', door: 'M0 100V50a50 50 0 0 1 100 0V100H68V72H32V100Z',
  eye: 'M0 50C25 10 75 10 100 50 75 90 25 90 0 50Z', ring: 'M50 0A50 50 0 1 1 49.9 0Z',
} as const;
export type Cut = keyof typeof CUTS;

/** Moves slowly back and forth while its screen is open, and stands still for people who've asked their phone for less motion. */
export function Drift({ children, style, to, ms = 9000 }: { children: ReactNode; style?: StyleProp<ViewStyle>; /** Where it goes: points across and down, degrees, and size. */ to: { x?: number; y?: number; turn?: number; size?: number }; ms?: number }) {
  const at = useRef(new Animated.Value(0)).current, open = useIsFocused();
  useEffect(() => {
    if (!open) return;
    let on = true, loop: Animated.CompositeAnimation | undefined;
    const go = (toValue: number) => Animated.timing(at, { toValue, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web', isInteraction: false });
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then((still) => { if (on && !still) { loop = Animated.loop(Animated.sequence([go(1), go(0)])); loop.start(); } });
    return () => { on = false; loop?.stop(); };
  }, [open, at, ms]);
  const from = (a: number, b: number) => at.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  return <Animated.View pointerEvents="none" style={[style, { transform: [{ translateX: from(0, to.x ?? 0) }, { translateY: from(0, to.y ?? 0) }, { rotate: at.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${to.turn ?? 0}deg`] }) }, { scale: from(1, to.size ?? 1) }] }]}>{children}</Animated.View>;
}

/** One shape, placed by its style. */
export function Shape({ cut, size, color, middle, style, still }: { cut: Cut; size: number; color: string; middle?: string; style?: ViewStyle; /** For lists and small tiles. */ still?: boolean }) {
  const art = <Svg width={size} height={size} viewBox="0 0 100 100"><Path d={CUTS[cut]} fill={color} />{(cut === 'eye' || cut === 'ring') && <Circle cx="50" cy="50" r={cut === 'eye' ? 17 : 22} fill={middle} />}</Svg>, where: ViewStyle = { position: 'absolute', ...style };
  return still ? <View pointerEvents="none" style={where}>{art}</View> : <Drift to={{ x: -8, y: 10, turn: 9 }} ms={7000 + size * 20} style={where}>{art}</Drift>;
}

/** A part of a page in one bold colour, from edge to edge. */
export const Block = ({ hue, children, style, cuts }: { hue: Hue; children?: ReactNode; style?: StyleProp<ViewStyle>; /** Shapes behind what's in it. */ cuts?: ReactNode }) => <View style={[{ backgroundColor: HUES[hue].back, overflow: 'hidden' }, style]}>{cuts}{children}</View>;
