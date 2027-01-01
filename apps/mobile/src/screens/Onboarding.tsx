import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import * as Saved from '../lib/draft';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DISCIPLINES, type Discipline, type StageRole, type TheatreCard } from '@kala/types';
import { USAGE_WORDING, usernameFrom } from '@kala/business-logic';
import { username as usernameRule } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, flip, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { Camera, Check as Tick, Clapperboard, Feather, Footprints, MonitorSmartphone, Music, Palette, PenTool, Scissors, Shapes } from 'lucide-react-native';
import { Tile } from '../components/Logo';
import { joining } from './Landing';
import { House } from './Theatres';
import { Go, T } from '../components/text';
import { Button, Check, Field, Input, Load, Title, type Icon } from '../components/ui';

/** The one choice people make, and can change in Settings. */
const WAYS: { roles: StageRole[]; label: string; about: string; tiles: (0 | 1 | 2 | 3)[]; back: string }[] = [
  { roles: ['audience'], label: 'To look and listen', about: 'I’m a viewer. I enjoy what other people make.', tiles: [3], back: '#07615d' },
  { roles: ['performer'], label: 'To show what I make', about: 'I’m an artist, just begun or after many years.', tiles: [0], back: '#a82a19' },
  { roles: ['performer', 'audience'], label: 'Both', about: 'I make things, and I love what others make.', tiles: [0, 3], back: '#4a3585' },
];
/** Each art form has a picture and a colour that lights up when it's chosen. */
const ARTS: Record<Discipline, [Icon, string]> = { 'Painting and drawing': [Palette, '#ff7d66'], Photography: [Camera, '#f6b022'], Music: [Music, '#4fc9c0'], Dance: [Footprints, '#ff9ec4'], Sculpture: [Shapes, '#e0a878'], 'Digital art': [MonitorSmartphone, '#7fb2ff'], Illustration: [PenTool, '#b79bff'], 'Film and animation': [Clapperboard, '#ff7d66'], 'Literature and poetry': [Feather, '#ffd27a'], 'Craft and design': [Scissors, '#8fd6a0'] };
const LAST = 2;
const EMPTY = { roles: null as StageRole[] | null, disciplines: [] as Discipline[], displayName: '', username: '', /** They chose the username themselves. */ own: false, step: 0 };
type Draft = typeof EMPTY;

export function Onboarding({ who, name, onDone }: { who: string; name: string; onDone: (makes: boolean | null) => void }) {
  const [saved, setSaved] = useState<Draft | null>(null);
  useEffect(() => { // Google gives a name. Answers kept by an older version of the app start again.
    Saved.load<Draft>(who).then((d) => setSaved(d && 'roles' in d ? d : { ...EMPTY, displayName: name, username: usernameFrom(name) })); }, [who, name]);
  return saved ? <Steps who={who} saved={saved} onDone={onDone} /> : <ActivityIndicator color={C.main} style={{ flex: 1 }} />;
}

function Steps({ who, saved, onDone }: { who: string; saved: Draft; onDone: (makes: boolean | null) => void }) {
  const [f, setF] = useState(saved), [adult, setAdult] = useState(false), [terms, setTerms] = useState(false), [count, setCount] = useState(false), [busy, setBusy] = useState(false);
  const { act } = useAct(), nav = useNav(), inset = useSafeAreaInsets(), scroll = useRef<ScrollViewInstance>(null);
  const set = (p: Partial<Draft>) => setF((x) => ({ ...x, ...p }));
  // Lets someone close the app halfway and pick up where they stopped.
  useEffect(() => { Saved.save(who, f); }, [f, who]);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [f.step]);

  const wellFormed = usernameRule.safeParse(f.username).success;
  const { data: free } = useQuery({ queryKey: ['username', f.username], queryFn: () => api.usernameAvailable(f.username), enabled: wellFormed });
  const makes = !!f.roles?.includes('performer'), ready = [!!f.roles, f.disciplines.length > 0, !!f.displayName.trim() && wellFormed && free === true && adult && terms][f.step];
  const finish = async () => {
    const { step: _s, own: _o, roles, ...rest } = f;
    setBusy(true);
    const p = await act(async () => {
      onDone(makes); // Before the session refreshes, or the app would open Home first.
      return api.completeOnboarding({ ...rest, stageRoles: roles!, interests: [], bio: '', city: '', showCity: true, adult: true, terms: true });
    });
    setBusy(false);
    if (!p) return onDone(null);
    if (count) await act(() => api.setChoice('usage', true, USAGE_WORDING));
    api.recordArrival('direct').catch(() => {});
    track('sign_up', { method: joining.method });
    track('onboarding_complete', { role: p.role, disciplines: p.disciplines.join(','), interests_count: p.interests.length });
    Saved.clear();
  };
  const nameHint = !f.username ? 'Lowercase letters, numbers and underscores.' : !wellFormed ? 'Use 3 to 20 lowercase letters, numbers or underscores.' : free === undefined ? 'Checking…' : free ? `${f.username} is available.` : `${f.username} is taken.`;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.canvas }}>
      <View accessibilityLabel={`Step ${f.step + 1} of 3`} accessible style={{ flexDirection: 'row', gap: 6, paddingTop: inset.top + 16, paddingHorizontal: 16, paddingBottom: 12 }}>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= f.step ? C.main : C.line }} />)}</View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {f.step === 0 && <><Title sub="You can change this whenever you like.">What brings you here?</Title><View accessibilityRole="radiogroup" style={{ gap: 12 }}>{WAYS.map(({ roles, label, about, tiles, back }) => { const on = f.roles?.join() === roles.join(); return (
          <Pressable key={label} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={() => set({ roles, step: 1 })} style={({ pressed }) => ({ minHeight: 158, borderRadius: 28, borderWidth: 3, borderColor: on ? C.main : 'transparent', overflow: 'hidden', backgroundColor: back, flexDirection: 'row', alignItems: 'stretch', opacity: pressed ? 0.85 : 1 })}>
            <View style={{ flex: 1, padding: 20, justifyContent: 'flex-end', gap: 2 }}><T head size={25} color="#fff">{label}</T><T size={16} color="#fff">{about}</T></View>
            <View style={{ width: 132, alignItems: 'center', justifyContent: 'center' }}>{tiles.length > 1 ? <View style={{ flexDirection: 'row', borderRadius: 14, overflow: 'hidden', marginRight: 14 }}>{tiles.map((x) => <Tile key={x} letter={x} size={57} />)}</View> : <View style={{ borderRadius: 20, overflow: 'hidden', marginRight: 14 }}><Tile letter={tiles[0]!} size={100} /></View>}</View>
          </Pressable>); })}</View></>}
        {f.step === 1 && <><Title sub="One is enough. It decides what you see first.">{makes ? 'What do you make?' : 'What do you love?'}</Title><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{DISCIPLINES.map((d) => { const on = f.disciplines.includes(d), [I, tint] = ARTS[d]; return (
          <Pressable key={d} accessibilityRole="checkbox" accessibilityLabel={d} accessibilityState={{ checked: on }} onPress={() => set({ disciplines: flip(f.disciplines, d) })} style={({ pressed }) => ({ flexBasis: '47%', flexGrow: 1, height: 100, borderRadius: 20, padding: 14, justifyContent: 'space-between', backgroundColor: on ? tint : C.surface, opacity: pressed ? 0.8 : 1 })}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><I size={26} color={on ? C.night : tint} />{on && <Tick size={22} color={C.night} />}</View><T size={16} w={600} color={on ? C.night : C.ink} numberOfLines={2} maxFontSizeMultiplier={1.1} style={{ lineHeight: 20 }}>{d}</T></Pressable>); })}</View></>}
        {f.step === LAST && <><Title>What’s your name?</Title><View style={{ gap: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 24, backgroundColor: C.soft, padding: 16 }}><View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: C.main }}><T head size={30} color={C.night} maxFontSizeMultiplier={1}>{[...(f.displayName.trim() || '?')][0]!.toUpperCase()}</T></View><View style={{ flex: 1 }}><T head size={23} numberOfLines={1}>{f.displayName.trim() || 'Your name'}</T><T size={15} color={C.muted} numberOfLines={1}>{makes ? 'Artist' : 'Viewer'}{f.disciplines.length > 0 && `, ${f.disciplines.slice(0, 2).join(', ').toLowerCase()}`}</T></View></View>
          <Field label="Name"><Input accessibilityLabel="Name" autoComplete="name" maxLength={60} value={f.displayName} onChangeText={(displayName) => set({ displayName, ...(f.own ? {} : { username: usernameFrom(displayName) }) })} /></Field>
          <Field label="Username" hint={<T size={14} accessibilityLiveRegion="polite" color={wellFormed && free === false ? C.danger : wellFormed && free ? C.main : C.muted} style={{ marginTop: 6 }}>{nameHint}</T>}><Input accessibilityLabel="Username" autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={20} value={f.username} onChangeText={(v) => set({ username: v.toLowerCase().trim(), own: true })} /></Field>
          <View style={{ borderRadius: 20, backgroundColor: C.surface, paddingHorizontal: 14, paddingVertical: 10, gap: 4 }}><Check on={adult} onChange={setAdult}>I’m 18 or older.</Check>
          <Check on={terms} onChange={setTerms}>I accept the <Go onPress={() => nav.navigate('Legal', { page: 'terms' })}>Terms</Go>, the <Go onPress={() => nav.navigate('Legal', { page: 'privacy' })}>Privacy notice</Go> and the <Go onPress={() => nav.navigate('Legal', { page: 'guidelines' })}>Community Guidelines</Go>.</Check>
          <Check on={count} onChange={setCount}>{`Optional: ${USAGE_WORDING}`}</Check></View>
        </View></>}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: inset.bottom + 14 }}>
        {f.step ? <Button look="quiet" big label="Back" onPress={() => set({ step: f.step - 1 })} /> : <Button look="bare" wide label="Sign out" onPress={() => act(() => api.signOut())} style={{ flex: 1 }} />}
        {f.step > 0 && <Button big disabled={!ready} busy={busy} label={f.step === LAST ? 'Come in' : 'Continue'} onPress={() => (f.step === LAST ? finish() : set({ step: f.step + 1 }))} style={{ flex: 1 }} />}
      </View>
    </KeyboardAvoidingView>
  );
}

/** The first thing to belong to. More can be joined at any time. */
export function FindPlace({ onDone }: { onDone: () => void }) {
  const { data: me } = useSession(), inset = useSafeAreaInsets(), { act } = useAct(), [find, setFind] = useState(''), q = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const word = find.trim().toLowerCase(), here = (me?.city ?? '').toLowerCase(), found = (q.data ?? []).filter((t) => !t.partOf && (!t.needsInvite || t.role) && `${t.name} ${t.city}`.toLowerCase().includes(word)).sort((a, b) => Number(!!here && b.city.toLowerCase() === here) - Number(!!here && a.city.toLowerCase() === here) || b.memberCount - a.memberCount), joined = found.some((t) => t.role);
  const join = async (t: TheatreCard) => { if (await act(async () => { await api.joinTheatre(t.id); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: false }); };
  return (
    <View style={{ flex: 1, backgroundColor: C.canvas }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: inset.top + 24, gap: 14 }}>
        <Title sub="A theatre is your university, city or group on KALA. Its people make a canvas together. Join as many as you like.">Find your theatre</Title>
        <Input accessibilityLabel="Find a theatre" placeholder="University, city or group" value={find} onChangeText={setFind} />
        <Load q={q}>{() => found.length ? found.map((t) => <House key={t.id} t={t} action={t.role ? <T w={600} color={C.main}>Joined</T> : <Button label="Join" accessibilityLabel={`Join ${t.name}`} onPress={() => join(t)} />} />) : <T center color={C.muted} style={{ padding: 20 }}>None by that name yet. You can open one later.</T>}</Load>
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: inset.bottom + 16, borderTopWidth: 1, borderColor: C.line }}><Button big wide look={joined ? 'primary' : 'quiet'} label={joined ? 'Continue' : 'Not now'} onPress={onDone} /></View>
    </View>
  );
}
