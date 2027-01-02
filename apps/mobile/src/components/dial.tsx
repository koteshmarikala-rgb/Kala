import { useEffect, useMemo, useRef } from 'react';
import { MoveHorizontal } from 'lucide-react-native';
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { C } from '../theme';
import { T } from './text';

const STEP = 23, R = 300, TALL = 142, NATIVE = Platform.OS !== 'web';
/** Long names don't fit on the curve. */
const SHORT: Record<string, string> = { 'Painting and drawing': 'Painting', 'Film and animation': 'Film', 'Literature and poetry': 'Poetry', 'Craft and design': 'Craft' };
/** A dial to turn or tap. `now` is the word at the top. */
export function Dial({ words, now, onTurn, moods }: { /** The words are moods, not art forms. */ moods: boolean; words: string[]; now: string; onTurn: (word: string) => void }) {
  const { width } = useWindowDimensions(), at = Math.max(0, words.indexOf(now)), turn = useRef(new Animated.Value(at)).current, latest = useRef({ at, words, onTurn });
  latest.current = { at, words, onTurn };
  useEffect(() => { let on = true; AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => { if (!on) return; if (still) turn.setValue(at); else Animated.spring(turn, { toValue: at, bounciness: 4, useNativeDriver: NATIVE }).start(); }); return () => { on = false; }; }, [at, turn]);
  const pan = useMemo(() => {
    const place = (dx: number) => Math.min(latest.current.words.length - 1, Math.max(0, latest.current.at - dx / 95));
    const end = (dx: number) => { const { at: from, words: ws, onTurn: tell } = latest.current, to = Math.round(place(dx)); if (to === from) Animated.spring(turn, { toValue: from, useNativeDriver: NATIVE }).start(); else tell(ws[to]!); };
    return PanResponder.create({ onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy), onPanResponderMove: (_, g) => turn.setValue(place(g.dx)), onPanResponderRelease: (_, g) => end(g.dx), onPanResponderTerminate: (_, g) => end(g.dx), onPanResponderTerminationRequest: () => false });
  }, [turn]);
  const rotate = turn.interpolate({ inputRange: [-10, 10], outputRange: [`${10 * STEP}deg`, `${-10 * STEP}deg`] }), pivot = { position: 'absolute', left: width / 2, top: R + 46, width: 0, height: 0 } as const;
  const change = (by: number) => { const to = words[at + by]; if (to) onTurn(to); };
  return (
    <View {...pan.panHandlers} accessible={false} style={{ height: TALL, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: width / 2 - R - 46, top: 0, width: 2 * (R + 46), height: 2 * (R + 46), borderRadius: R + 46, backgroundColor: 'rgba(255,255,255,0.08)' }} />
      <Animated.View style={[pivot, { transform: [{ rotate }] }]}>
        {Array.from({ length: (words.length + 3) * 8 }, (_, i) => <View key={i} style={{ position: 'absolute', left: -1, top: -7, width: 2, height: i % 8 ? 12 : 18, borderRadius: 1, backgroundColor: '#6d6590', transform: [{ rotate: `${(i / 8 - 2) * STEP}deg` }, { translateY: -(R - 36) }] }} />)}
        {words.map((word, i) => <View key={word} style={{ position: 'absolute', left: -80, top: -24, width: 160, height: 48, alignItems: 'center', transform: [{ rotate: `${i * STEP}deg` }, { translateY: -(R + 2) }] }}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: i === at }} accessibilityLabel={`Show ${word.toLowerCase()} works`} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => change(e.nativeEvent.actionName === 'increment' ? 1 : -1)} onPress={() => onTurn(word)} style={{ minHeight: 48, maxWidth: i === at ? 160 : 106, justifyContent: 'center' }}><T head size={i === at ? 25 : 18} color={i === at ? C.main : C.muted} numberOfLines={1} maxFontSizeMultiplier={1.1}>{SHORT[word] ?? word}</T></Pressable></View>)}
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', left: width / 2 - 2, top: 72, width: 4, height: 20, borderRadius: 2, backgroundColor: C.main }} />
      <View pointerEvents="none" accessible accessibilityLabel={moods ? 'Turn for another mood' : 'Turn for another art form'} style={{ position: 'absolute', left: 0, right: 0, bottom: 16, alignItems: 'center' }}><MoveHorizontal size={24} color={C.muted} /></View>
    </View>
  );
}
