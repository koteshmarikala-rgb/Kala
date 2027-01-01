import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Building2, Check, Eye, Heart, MessageCircle, PenLine, Plus, UserPlus, X, type LucideIcon } from 'lucide-react-native';
import type { GuideProgress, GuideStep } from '@kala/types';
import { GUIDE, guideNow } from '@kala/business-logic';
import { track } from '@kala/analytics';
import { api, useSession } from '../lib/app';
import { readKept, writeKept } from '../lib/kept';
import { navigator } from '../lib/nav';
import { C } from '../theme';
import { T } from './text';
import { Button, IconButton } from './ui';

// The first steps on KALA. Their words and order are shared with the website, and what's done comes from KALA itself.
interface Kept { started?: boolean; hidden?: boolean; skipped?: GuideStep[] }
const memory = new Map<string, Kept>(), listeners = new Set<() => void>(), file = (id: string) => `guide-${id}`;
const put = (id: string, k: Kept) => { memory.set(id, k); listeners.forEach((f) => f()); };
const keep = (id: string, k: Kept) => { put(id, k); writeKept(file(id), JSON.stringify(k)); };
export const restartGuide = (id: string) => keep(id, { started: true });

function useFirst() {
  const { data: me } = useSession(), id = me?.id ?? '';
  const kept = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => memory.get(id));
  useEffect(() => { if (id && !memory.has(id)) readKept(file(id)).then((s) => { if (memory.has(id)) return; let k: Kept = {}; try { k = JSON.parse(s ?? '{}') as Kept; } catch { /* starts again */ } put(id, k); }); }, [id]);
  const { data: p } = useQuery({ queryKey: ['guide', id], queryFn: () => api.guide(), enabled: !!me?.onboarded && !me.suspended && !!kept && !kept.hidden });
  if (!me || !p || !kept || kept.hidden) return null;
  return { id, kept, p, ...guideNow(me.stageRoles, p, kept.skipped), set: (k: Kept) => keep(id, { ...kept, ...k }) };
}

const LOOK: Record<GuideStep, [LucideIcon, string]> = { share: [Plus, '#d0331f'], mean: [PenLine, '#5b3a86'], feel: [Heart, '#d0331f'], say: [Eye, '#0b7f7a'], theatre: [Building2, '#2c4a8a'], meet: [UserPlus, '#0b7f7a'], reply: [MessageCircle, '#5b3a86'] };
const GO: Record<GuideStep, string> = { share: 'Add a piece', mean: 'Write what it means', feel: 'Show me one', say: 'Go to the work', theatre: 'See the theatres', meet: 'See their page', reply: 'Read what they saw' };
function go(s: GuideStep, { at }: GuideProgress) {
  if (s === 'share') navigator.navigate('Share');
  else if (s === 'theatre') navigator.navigate('AllTheatres');
  else if (s === 'meet') navigator.navigate('Profile', { username: at.meet! });
  else navigator.navigate('Work', { id: at[s]! });
}

/** On the canvas, one step at a time. It goes by itself once they're done, and waits in Settings once it's put away. */
export function FirstSteps() {
  const g = useFirst(), fresh = !!g && !g.kept.started && !!g.current;
  useEffect(() => { if (fresh) g.set({ started: true }); });
  if (!g || (!g.current && !g.kept.started)) return null;
  const { steps, current, p, kept } = g, done = steps.filter((s) => s.done).length, box = { borderRadius: 20, backgroundColor: C.surface, marginHorizontal: 16, marginBottom: 16, padding: 16, gap: 12 } as const;
  if (!current) {
    const left = (kept.skipped ?? []).some((s) => steps.some((x) => x.step === s && !x.done));
    return <View style={box}><View><T head size={21}>{left ? 'That’s all for now' : 'You know your way around'}</T><T color={C.muted}>{left ? 'The steps you left for later are still here when you want them.' : 'Show, feel, reply. That’s all of KALA. Enjoy it.'}</T></View><View style={{ flexDirection: 'row', gap: 10 }}>{left && <Button look="quiet" label="Show them" onPress={() => g.set({ skipped: [] })} />}<Button look="soft" label="Close" onPress={() => g.set({ hidden: true })} /></View></View>;
  }
  const [I, back] = LOOK[current];
  return (
    <View style={box}>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: back }}><I size={26} color="#fff" /></View>
        <View style={{ flex: 1 }}><T size={15} color={C.main}>{steps.length > 1 ? `Step ${steps.findIndex((s) => s.step === current) + 1} of ${steps.length}` : 'Your first step'}</T><T head size={22} style={{ lineHeight: 27 }}>{GUIDE[current].title}</T></View>
        <View style={{ marginTop: -8, marginRight: -8 }}><IconButton label="Put the guide away" icon={X} color={C.muted} onPress={() => g.set({ hidden: true })} /></View>
      </View>
      <T color={C.muted}>{GUIDE[current].text}</T>
      <View style={{ flexDirection: 'row', gap: 6 }}><Button label={GO[current]} onPress={() => go(current, p)} /><Button look="bare" label="Later" onPress={() => { track('guide_skip', { step: current }); g.set({ skipped: [...(kept.skipped ?? []), current] }); }} /></View>
      {steps.length > 1 && <View accessible accessibilityLabel={`${done} of ${steps.length} done`} style={{ flexDirection: 'row', gap: 6 }}>{steps.map((s) => <View key={s.step} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: s.done ? C.main : s.step === current ? C.muted : C.line }} />)}</View>}
    </View>
  );
}

/** Says so when a step has just been done somewhere other than the canvas, and leads to the next one. */
export function FirstNext() {
  const g = useFirst(), inset = useSafeAreaInsets(), before = useRef<{ id: string; done: GuideStep[] } | null>(null), [just, setJust] = useState<GuideStep | null>(null);
  const done = g?.p.done, id = g?.id, steps = g?.steps, started = g?.kept.started, next = g?.current ?? null;
  useEffect(() => {
    if (!done || !id) return;
    const was = before.current; before.current = { id, done };
    if (!started || was?.id !== id) return;
    const fresh = done.find((s) => !was.done.includes(s) && steps!.some((x) => x.step === s));
    if (!fresh) return;
    track('guide_step', { step: fresh });
    // The canvas shows the next step itself, and after a feeling the next question opens by itself.
    if (navigator.getCurrentRoute()?.name !== 'Start' && !(fresh === 'feel' && next === 'say')) setJust(fresh);
  }, [done, id, started]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!just) return;
    const t = setTimeout(() => setJust(null), 10_000), off = navigator.addListener('state', () => { if (navigator.getCurrentRoute()?.name === 'Start') setJust(null); });
    return () => { clearTimeout(t); off(); };
  }, [just]);
  if (!g || !just) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 12, right: 12, top: inset.top + 62, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, backgroundColor: '#fff', padding: 10, paddingLeft: 14, boxShadow: '0 6px 24px rgba(0,0,0,0.45)' }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.main }}><Check size={19} color={C.night} /></View>
      <T color={C.night} style={{ flex: 1 }}>{next ? <>Done. Next: <T w={700} color={C.night}>{GUIDE[next].title.toLowerCase()}</T></> : 'Done. That was the last step.'}</T>
      {next && <Button label="Go" onPress={() => { setJust(null); go(next, g.p); }} />}
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setJust(null)} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><X size={20} color={C.night} /></Pressable>
    </View>
  );
}
