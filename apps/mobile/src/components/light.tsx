import { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { C } from '../theme';
import { Picture } from './ui';

/** Lets a picture sink into the dark, so that words on it can be read. `from` is where the dark starts, from 0 at the top to 1. */
export function Scrim({ from = 0.35, color = C.canvas, top, strong = 1 }: { from?: number; color?: string; /** A little dark at the top too, for buttons there. */ top?: boolean; strong?: number }) {
  const id = `scrim${useId().replace(/\W/g, '')}`;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width="100%" height="100%"><Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity={top ? 0.55 : 0} /><Stop offset={top ? 0.2 : 0} stopColor={color} stopOpacity="0" /><Stop offset={from} stopColor={color} stopOpacity="0" /><Stop offset={from + (1 - from) * 0.55} stopColor={color} stopOpacity={strong * 0.72} /><Stop offset="1" stopColor={color} stopOpacity={strong} /></LinearGradient></Defs><Rect width="100%" height="100%" fill={`url(#${id})`} /></Svg></View>;
}
/** The work's own colours on the floor under it: the same picture, out of focus, fading at both ends. */
export function Glow({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  const id = `glow${useId().replace(/\W/g, '')}`;
  return <View pointerEvents="none" style={[{ overflow: 'hidden' }, style]}><Picture uri={uri} blur style={{ width: '100%', height: '100%', opacity: 0.6, transform: [{ scale: 1.3 }] }} /><View style={StyleSheet.absoluteFill}><Svg width="100%" height="100%"><Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.canvas} stopOpacity="1" /><Stop offset="0.45" stopColor={C.canvas} stopOpacity="0.25" /><Stop offset="1" stopColor={C.canvas} stopOpacity="1" /></LinearGradient></Defs><Rect width="100%" height="100%" fill={`url(#${id})`} /></Svg></View></View>;
}
/** An empty stage: one light, and where it lands. */
export const Pool = ({ wide, tall }: { wide: number; tall: number }) => (
  <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}><Svg width={wide} height={tall} viewBox="0 0 400 400" preserveAspectRatio="none"><Defs><LinearGradient id="pool-beam" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#ffe9b8" stopOpacity="0" /><Stop offset="0.2" stopColor="#ffe9b8" stopOpacity="0.24" /><Stop offset="1" stopColor="#ffe9b8" stopOpacity="0.05" /></LinearGradient><RadialGradient id="pool" cx="0.5" cy="0.5" rx="0.5" ry="0.5"><Stop offset="0" stopColor="#ffdf9a" stopOpacity="0.75" /><Stop offset="0.5" stopColor="#f6b022" stopOpacity="0.28" /><Stop offset="1" stopColor="#f6b022" stopOpacity="0" /></RadialGradient></Defs><Polygon points="178,0 222,0 345,345 55,345" fill="url(#pool-beam)" /><Ellipse cx="200" cy="345" rx="185" ry="52" fill="url(#pool)" /></Svg></View>
);
