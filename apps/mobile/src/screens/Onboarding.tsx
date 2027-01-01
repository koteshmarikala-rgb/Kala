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
import { Brush, Eye, Sparkles } from 'lucide-react-native';
import { joining } from './Landing';
import { House } from './Theatres';
import { Go, T } from '../components/text';
import { Button, Check, Chip, Chips, Field, Input, Load, Title, type Icon } from '../components/ui';

/** The one choice people make, and can change in Settings. */
const WAYS: { roles: StageRole[]; label: string; about: string; icon: Icon; back: string }[] = [
  { roles: ['audience'], label: 'To look and listen', about: 'I’m a viewer. I enjoy what other people make.', icon: Eye, back: '#0b7f7a' },
  { roles: ['performer'], label: 'To show what I make', about: 'I’m an artist, whether I’ve just begun or have done it for years.', icon: Brush, back: '#d0331f' },
  { roles: ['performer', 'audience'], label: 'Both', about: 'I make things, and I love what others make.', icon: Sparkles, back: '#5b3a86' },
];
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
        {f.step === 0 && <><Title sub="You can change this whenever you like.">What brings you to KALA?</Title><View accessibilityRole="radiogroup" style={{ gap: 12 }}>{WAYS.map(({ roles, label, about, icon: I, back }) => { const on = f.roles?.join() === roles.join(); return (
          <Pressable key={label} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={() => set({ roles, step: 1 })} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 20, borderWidth: 2, padding: 16, borderColor: on ? C.main : 'transparent', backgroundColor: C.surface }}><View style={{ width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: back }}><I size={28} color="#fff" /></View><View style={{ flex: 1 }}><T head size={22}>{label}</T><T size={15} color={C.muted}>{about}</T></View></Pressable>); })}</View></>}
        {f.step === 1 && <><Title sub="One is enough. It decides what you see first.">{makes ? 'Which art forms are yours?' : 'What do you like to look at or hear?'}</Title><Chips>{DISCIPLINES.map((d) => <Chip key={d} label={d} on={f.disciplines.includes(d)} onPress={() => set({ disciplines: flip(f.disciplines, d) })} />)}</Chips></>}
        {f.step === LAST && <><Title>How should people know you?</Title><View style={{ gap: 18 }}>
          <Field label="Name"><Input accessibilityLabel="Name" autoComplete="name" maxLength={60} value={f.displayName} onChangeText={(displayName) => set({ displayName, ...(f.own ? {} : { username: usernameFrom(displayName) }) })} /></Field>
          <Field label="Username" hint={<T size={14} accessibilityLiveRegion="polite" color={wellFormed && free === false ? C.danger : wellFormed && free ? C.main : C.muted} style={{ marginTop: 6 }}>{nameHint}</T>}><Input accessibilityLabel="Username" autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={20} value={f.username} onChangeText={(v) => set({ username: v.toLowerCase().trim(), own: true })} /></Field>
          <Check on={adult} onChange={setAdult}>I’m 18 or older.</Check>
          <Check on={terms} onChange={setTerms}>I accept the <Go onPress={() => nav.navigate('Legal', { page: 'terms' })}>Terms</Go>, the <Go onPress={() => nav.navigate('Legal', { page: 'privacy' })}>Privacy notice</Go> and the <Go onPress={() => nav.navigate('Legal', { page: 'guidelines' })}>Community Guidelines</Go>.</Check>
          <Check on={count} onChange={setCount}>{`Optional: ${USAGE_WORDING}`}</Check>
        </View></>}
      </ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16, paddingBottom: inset.bottom + 16, borderTopWidth: 1, borderColor: C.line }}>
        {f.step ? <Button look="bare" label="Back" onPress={() => set({ step: f.step - 1 })} /> : <Button look="bare" label="Sign out" onPress={() => act(() => api.signOut())} />}
        <Button disabled={!ready} busy={busy} label={f.step === LAST ? 'Come in' : 'Continue'} onPress={() => (f.step === LAST ? finish() : set({ step: f.step + 1 }))} />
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
