import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import type { WorkCard } from '@kala/types';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { Cover } from './cards';
import { Sound, Video } from './players';
import { T } from './text';
import { Picture } from './ui';

/** Room for the bar at the top of a lit screen, under the phone's own status line. */
export const BAR = 62;
/** A lit screen's own top bar: the way back, and what else can be done. The page moves underneath it. */
export function Bar({ children, label }: { label?: string; children?: ReactNode }) {
  const nav = useNav(), inset = useSafeAreaInsets(), { routes, index } = nav.getState(), home = routes[index - 1]?.name === 'Start';
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: inset.top + 8, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => (nav.canGoBack() ? nav.goBack() : nav.navigate('Start'))} style={[PILL, { paddingLeft: 10, paddingRight: 18 }]}><ChevronLeft size={22} color={C.ink} /><T w={600} maxFontSizeMultiplier={1.2}>{label ?? (home ? 'Canvas' : 'Back')}</T></Pressable>
      {children && <View style={[PILL, { paddingHorizontal: 4 }]}>{children}</View>}
    </View>
  );
}
const PILL = { minHeight: 46, borderRadius: 23, backgroundColor: 'rgba(58,50,92,0.92)', flexDirection: 'row', alignItems: 'center', gap: 4 } as const;

/** Light falling from above. It goes after the work, so that it falls on it, except for words, which stay easy to read in front of it. */
export const Beam = ({ wide }: { wide: number }) => (
  <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: wide, height: 520 }}><Svg width="100%" height="100%" viewBox="0 0 400 520" preserveAspectRatio="none"><Defs><LinearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#ffe9b8" stopOpacity="0.3" /><Stop offset="0.35" stopColor="#ffe9b8" stopOpacity="0.12" /><Stop offset="1" stopColor="#ffe9b8" stopOpacity="0" /></LinearGradient></Defs><Polygon points="172,0 228,0 420,520 -20,520" fill="url(#beam)" /></Svg></View>
);
const SIDES = [['top', '0', '0', '0', '1'], ['bottom', '0', '1', '0', '0'], ['left', '0', '0', '1', '0'], ['right', '1', '0', '0', '0']] as const;
/** Lets a picture's edges melt into the dark. */
const Melt = () => (
  <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width="100%" height="100%"><Defs>{SIDES.map(([id, x1, y1, x2, y2]) => <LinearGradient key={id} id={`melt-${id}`} x1={x1} y1={y1} x2={x2} y2={y2}><Stop offset="0" stopColor={C.canvas} stopOpacity="1" /><Stop offset="1" stopColor={C.canvas} stopOpacity="0" /></LinearGradient>)}</Defs>
    <Rect x="0" y="0" width="100%" height="16%" fill="url(#melt-top)" /><Rect x="0" y="76%" width="100%" height="24.5%" fill="url(#melt-bottom)" /><Rect x="0" y="0" width="9%" height="100%" fill="url(#melt-left)" /><Rect x="91%" y="0" width="9.5%" height="100%" fill="url(#melt-right)" /></Svg></View>
);

/** A work at full size: the whole picture, melting into the dark until it's tapped, the player, or all the words. `wide` and `tall` are the most room it has. */
export function Shown({ w, url, wide, tall: most, still, onPlay }: { /** Without its player, while it's out of sight. */ still?: boolean; w: WorkCard; url: string | null; wide: number; tall: number; onPlay?: () => void }) {
  const [lights, setLights] = useState(false), shape = w.width / w.height || 1, tall = Math.min(most, wide / shape);
  return (
    <View style={{ alignItems: 'center' }}>
      {w.mediaKind === 'video' ? still ? <View style={{ alignSelf: 'stretch', marginHorizontal: 16, aspectRatio: shape, maxHeight: most }}><Cover work={w} /></View> : <View style={{ alignSelf: 'stretch', marginHorizontal: 16 }}><Video key={w.id} uri={url!} poster={w.thumbUrl} width={w.width} height={w.height} title={w.title} onPlay={onPlay} /></View>
        : w.mediaKind === 'image' ? <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${w.title}. ${lights ? 'Lights down' : 'Lights up'}`} onPress={() => setLights(!lights)} style={{ height: tall, width: tall * shape }}><Picture uri={url!} fit="contain" style={{ height: tall, width: tall * shape }} />{!lights && <Melt />}</Pressable>
          : w.mediaKind === 'text' ? <View style={{ alignSelf: 'stretch', marginHorizontal: 16, borderRadius: 8, backgroundColor: '#fff6e2', paddingHorizontal: 24, paddingVertical: 28 }}><T head selectable size={22} color={C.night} style={{ lineHeight: 34 }}>{w.body}</T></View>
            : <View style={{ alignSelf: 'stretch', marginHorizontal: 16, borderRadius: 14, overflow: 'hidden' }}><View style={{ height: Math.min(tall, 260) }}><Cover work={w} /></View>{!still && <Sound key={w.id} uri={url!} title={w.title} />}</View>}
    </View>
  );
}
