import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import * as Saved from '../lib/draft';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DISCIPLINES, INTERESTS, type Discipline, type Role, type TheatreCard } from '@kala/types';
import { username as usernameRule } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, flip, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { Brush, Building2, Eye, Sprout } from 'lucide-react-native';
import { House } from './Theatres';
import { Go, T } from '../components/text';
import { Button, Check, Chip, Chips, Field, Input, Load, Title, type Icon } from '../components/ui';

/** Both sides of KALA come first. Anyone can do both, whatever they choose here. */
const WAYS: [Role, string, string, Icon, string][] = [
  ['artist', 'Show something I made', 'Put it on the canvas and hear what people see in it.', Brush, '#d0331f'], ['enthusiast', 'Enjoy what others make', 'Look, listen, and say what it means to you. No need to post.', Eye, '#0b7f7a'],
  ['learner', 'Learn an art form', 'Find your way in, with others beside you.', Sprout, '#5b3a86'], ['organisation', 'Bring a group or a place', 'A school, company, gallery, studio or event.', Building2, '#2c4a8a'],
];
const LAST = 3;
const EMPTY = { role: null as Role | null, disciplines: [] as Discipline[], interests: [] as string[], displayName: '', username: '', bio: '', city: '', showCity: true, step: 0 };
type Draft = typeof EMPTY;

export function Onboarding({ who, onDone }: { who: string; onDone: (makes: boolean | null) => void }) {
  const [saved, setSaved] = useState<Draft | null>(null);
  useEffect(() => { Saved.load<Draft>(who).then((d) => setSaved(d ?? EMPTY)); }, [who]);
  return saved ? <Steps who={who} saved={saved} onDone={onDone} /> : <ActivityIndicator color={C.main} style={{ flex: 1 }} />;
}

function Steps({ who, saved, onDone }: { who: string; saved: Draft; onDone: (makes: boolean | null) => void }) {
  const [f, setF] = useState(saved), [adult, setAdult] = useState(false), [terms, setTerms] = useState(false), [busy, setBusy] = useState(false);
  const { act } = useAct(), nav = useNav(), inset = useSafeAreaInsets(), scroll = useRef<ScrollViewInstance>(null);
  const set = (p: Partial<Draft>) => setF((x) => ({ ...x, ...p }));
  // Lets someone close the app halfway and pick up where they stopped.
  useEffect(() => { Saved.save(who, f); }, [f, who]);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [f.step]);

  const wellFormed = usernameRule.safeParse(f.username).success;
  const { data: free } = useQuery({ queryKey: ['username', f.username], queryFn: () => api.usernameAvailable(f.username), enabled: wellFormed });
  const ready = [!!f.role, f.disciplines.length > 0, f.interests.length >= 5, !!f.displayName.trim() && wellFormed && free === true && adult && terms][f.step];
  const finish = async () => {
    const { step: _s, role, ...rest } = f;
    setBusy(true);
    const p = await act(async () => {
      onDone(role === 'artist' || role === 'learner'); // Before the session refreshes, or the app would open Home first.
      return api.completeOnboarding({ ...rest, role: role!, adult: true, terms: true });
    });
    setBusy(false);
    if (!p) return onDone(null);
    api.recordArrival('direct').catch(() => {});
    track('sign_up', { method: 'email' });
    track('onboarding_complete', { role: p.role, disciplines: p.disciplines.join(','), interests_count: p.interests.length });
    Saved.clear();
  };
  const nameHint = !f.username ? 'Lowercase letters, numbers and underscores.' : !wellFormed ? 'Use 3 to 20 lowercase letters, numbers or underscores.' : free === undefined ? 'Checking…' : free ? `${f.username} is available.` : `${f.username} is taken.`;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.canvas }}>
      <View accessibilityLabel={`Step ${f.step + 1} of 4`} accessible style={{ flexDirection: 'row', gap: 6, paddingTop: inset.top + 16, paddingHorizontal: 16, paddingBottom: 12 }}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= f.step ? C.main : C.line }} />)}</View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {f.step === 0 && <><Title sub="Only for today. You can do all of it, whenever you like.">What would you like to do first?</Title><View style={{ gap: 12 }}>{WAYS.map(([r, label, about, I, back]) => { const on = f.role === r; return (
          <Pressable key={r} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={() => set({ role: r, step: 1 })} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 20, borderWidth: 2, padding: 16, borderColor: on ? C.main : 'transparent', backgroundColor: C.surface }}><View style={{ width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: back }}><I size={28} color="#fff" /></View><View style={{ flex: 1 }}><T head size={22}>{label}</T><T size={15} color={C.muted}>{about}</T></View></Pressable>); })}</View></>}
        {f.step === 1 && <><Title sub="Choose as many as you like.">{f.role === 'artist' || f.role === 'learner' ? 'What do you make, or want to?' : 'What do you love?'}</Title><Chips>{DISCIPLINES.map((d) => <Chip key={d} label={d} on={f.disciplines.includes(d)} onPress={() => set({ disciplines: flip(f.disciplines, d) })} />)}</Chips></>}
        {f.step === 2 && <><Title sub={`${f.interests.length < 5 ? `Choose ${5 - f.interests.length} more` : 'Lovely, that’s enough'}. This is how KALA finds work and people for you.`}>What do you keep coming back to?</Title><Chips>{INTERESTS.map((d) => <Chip key={d} label={d} on={f.interests.includes(d)} onPress={() => set({ interests: flip(f.interests, d) })} />)}</Chips></>}
        {f.step === 3 && <><Title>How should people know you?</Title><View style={{ gap: 18 }}>
          <Field label="Name"><Input accessibilityLabel="Name" autoComplete="name" maxLength={60} value={f.displayName} onChangeText={(displayName) => set({ displayName })} onBlur={() => { if (!f.username) set({ username: f.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20) }); }} /></Field>
          <Field label="Username" hint={<T size={14} accessibilityLiveRegion="polite" color={wellFormed && free === false ? C.danger : wellFormed && free ? C.main : C.muted} style={{ marginTop: 6 }}>{nameHint}</T>}><Input accessibilityLabel="Username" autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={20} value={f.username} onChangeText={(v) => set({ username: v.toLowerCase().trim() })} /></Field>
          <Field label="City (optional)"><Input accessibilityLabel="City" maxLength={60} placeholder="Hyderabad" value={f.city} onChangeText={(city) => set({ city })} /></Field>
          <Check on={f.showCity} onChange={(showCity) => set({ showCity })}>Show my city on my profile and use it to suggest people nearby</Check>
          <Check on={adult} onChange={setAdult}>I’m 18 or older.</Check>
          <Check on={terms} onChange={setTerms}>I accept the <Go onPress={() => nav.navigate('Legal', { page: 'terms' })}>Terms</Go>, the <Go onPress={() => nav.navigate('Legal', { page: 'privacy' })}>Privacy notice</Go> and the <Go onPress={() => nav.navigate('Legal', { page: 'guidelines' })}>Community Guidelines</Go>.</Check>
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
