import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { LayoutDashboard, MapPin, Plus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession, useVisits } from '../lib/app';
import { navigator, useNav, type Props } from '../lib/nav';
import { C, HUES } from '../theme';
import { T } from '../components/text';
import type { Icon } from '../components/ui';
import { Around } from './Around';
import { Home } from './Home';
import { Landing } from './Landing';
import { FindPlace, Onboarding } from './Onboarding';

/** What the app opens on: the welcome page, joining, or its two places. */
export function Start({ route }: Props<'Start'>) {
  const { data: me } = useSession(), nav = useNav(), [makes, setMakes] = useState<boolean | null>(null), member = me?.onboarded ? me.id : undefined;
  useVisits(member);
  // After signing in or out, whatever was open belonged to someone else.
  const who = me === undefined ? undefined : me?.id ?? null, [was, setWas] = useState(who);
  useEffect(() => { if (who !== was) { setWas(who); if (was !== undefined && navigator.isReady() && navigator.canGoBack()) navigator.navigate('Start', undefined, { pop: true }); } }, [who, was]);
  if (me === undefined) return <View style={{ flex: 1, backgroundColor: C.canvas }} />;
  if (!me) return <Landing />;
  if (!me.onboarded) return <Onboarding key={me.id} who={me.id} name={me.displayName} onDone={setMakes} />;
  // Straight after joining: a theatre first, then a first piece for those who came to show one.
  if (makes !== null) return <FindPlace onDone={() => { if (makes) nav.navigate('Share', { first: true }); setMakes(null); }} />;
  return <Places key={me.id} asked={route.params} />;
}

function Places({ asked }: { asked: Props<'Start'>['route']['params'] }) {
  const [now, setNow] = useState<'canvas' | 'around'>('canvas'), [theatre, setTheatre] = useState<string | null>(null), nav = useNav(), inset = useSafeAreaInsets(), { width } = useWindowDimensions(), [seen, setSeen] = useState(asked);
  // Coming back from adding a piece: show the canvas it's on.
  if (asked !== seen) { setSeen(asked); if (asked?.theatre) { setNow('canvas'); setTheatre(asked.theatre); } }
  const place = (key: typeof now, label: string, I: Icon) => (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: now === key }} onPress={() => setNow(key)} style={{ flex: 1, flexDirection: 'row', gap: 8, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: now === key ? HUES.cream.back : 'transparent' }}>{width >= 350 && <I size={20} color={now === key ? C.night : '#fff'} />}<T w={600} color={now === key ? C.night : '#fff'} maxFontSizeMultiplier={1.15}>{label}</T></Pressable>);
  return (
    <View style={{ flex: 1, backgroundColor: C.canvas }}>
      {now === 'canvas' ? <Home chosen={theatre} onChoose={setTheatre} fresh={asked?.fresh} /> : <Around />}
      <View style={{ position: 'absolute', left: 14, right: 14, bottom: Math.max(16, inset.bottom + 6), flexDirection: 'row', gap: 10 }}>
        <View accessibilityRole="tablist" style={{ flex: 1, height: 68, borderRadius: 34, padding: 5, flexDirection: 'row', backgroundColor: C.night }}>{place('canvas', 'Canvas', LayoutDashboard)}{place('around', 'Around', MapPin)}</View>
        <Pressable accessibilityRole="button" accessibilityLabel="Add your piece" onPress={() => nav.navigate('Share', theatre && theatre !== 'all' ? { theatre } : undefined)} style={{ height: 68, borderRadius: 34, paddingLeft: 13, paddingRight: 19, flexDirection: 'row', gap: 7, alignItems: 'center', borderWidth: 4, borderColor: C.night, backgroundColor: C.main }}><Plus size={24} color={C.night} /><T size={15} w={700} color={C.night} maxFontSizeMultiplier={1.15}>Add</T></Pressable>
      </View>
    </View>
  );
}
