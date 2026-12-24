import { useState, useSyncExternalStore } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { DISCIPLINES, type Discipline } from '@kala/types';
import { C } from '../theme';
import { T } from './text';
import { Sheet } from './ui';

// One choice for the canvas, the Spotlight and the map, kept until the app closes.
let now: Discipline | null = null;
const hear = new Set<() => void>(), listen = (f: () => void) => { hear.add(f); return () => { hear.delete(f); }; }, read = () => now;
export const setArt = (d: Discipline | null) => { now = d; hear.forEach((f) => f()); };
/** The chosen art form, or null for all of them. */
export const useArt = () => useSyncExternalStore(listen, read, read);

/** A small button that narrows everything to one art form. `has` lists the ones there's something of. */
export function Arts({ has, onChoose = setArt, style }: { has?: Iterable<Discipline>; onChoose?: (d: Discipline | null) => void; style?: StyleProp<ViewStyle> }) {
  const art = useArt(), [open, setOpen] = useState(false), there = new Set(has ?? DISCIPLINES), list = [null, ...DISCIPLINES.filter((d) => there.has(d) || d === art)];
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`${art ?? 'All arts'}. Choose an art form`} hitSlop={6} onPress={() => setOpen(true)} style={({ pressed }) => [{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 38, paddingLeft: 16, paddingRight: 11, borderRadius: 19, backgroundColor: art ? C.main : C.soft, opacity: pressed ? 0.7 : 1 }, style]}><T size={15} w={600} color={art ? C.night : C.ink} maxFontSizeMultiplier={1.2}>{art ?? 'All arts'}</T><ChevronDown size={17} color={art ? C.night : C.ink} /></Pressable>
    {open && <Sheet title="Which art form?" onClose={() => setOpen(false)}><View>{list.map((d) => <Pressable key={d ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: d === art }} onPress={() => { setOpen(false); onChoose(d); }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54 }}><T size={18} w={d === art ? 600 : 400} style={{ flex: 1 }}>{d ?? 'All arts'}</T>{d === art && <Check size={24} color={C.main} />}</Pressable>)}</View></Sheet>}
  </>;
}
