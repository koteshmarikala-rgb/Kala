import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import * as Saved from '../lib/draft';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DISCIPLINES, INTERESTS, ROLES, type Discipline, type Role } from '@kala/types';
import { username as usernameRule } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, flip, useAct } from '../lib/app';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { People } from '../components/cards';
import { Go, T } from '../components/text';
import { Button, Check, Chip, Chips, Field, Input, Load, Title } from '../components/ui';

const BLURB: Record<Role, string> = {
  enthusiast: 'I’m here to enjoy the show: to look, listen and collect.', artist: 'I make things and I’m ready for the stage.',
  learner: 'I’m finding my way into an art form.', organisation: 'We’re a school, company, gallery, studio or event.',
};
const EMPTY = { role: null as Role | null, disciplines: [] as Discipline[], interests: [] as string[], displayName: '', username: '', bio: '', city: '', showCity: true, step: 0 };
type Draft = typeof EMPTY;

export function Onboarding({ who, onDone }: { who: string; onDone: () => void }) {
  const [saved, setSaved] = useState<Draft | null>(null);
  useEffect(() => { Saved.load<Draft>(who).then((d) => setSaved(d ?? EMPTY)); }, [who]);
  return saved ? <Steps who={who} saved={saved} onDone={onDone} /> : <ActivityIndicator color={C.green} style={{ flex: 1 }} />;
}

function Steps({ who, saved, onDone }: { who: string; saved: Draft; onDone: () => void }) {
  const [f, setF] = useState(saved), [adult, setAdult] = useState(false), [terms, setTerms] = useState(false), [busy, setBusy] = useState(false);
  const { act } = useAct(), nav = useNav(), inset = useSafeAreaInsets(), scroll = useRef<ScrollViewInstance>(null);
  const set = (p: Partial<Draft>) => setF((x) => ({ ...x, ...p }));
  // Lets someone close the app halfway and pick up where they stopped.
  useEffect(() => { Saved.save(who, f); }, [f, who]);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [f.step]);

  const wellFormed = usernameRule.safeParse(f.username).success;
  const { data: free } = useQuery({ queryKey: ['username', f.username], queryFn: () => api.usernameAvailable(f.username), enabled: wellFormed });
  const ready = [!!f.role, f.disciplines.length > 0, f.interests.length >= 5, !!f.displayName.trim() && wellFormed && free === true, adult && terms][f.step];
  const finish = async () => {
    const { step: _s, role, ...rest } = f;
    setBusy(true);
    const p = await act(async () => {
      const joined = await api.completeOnboarding({ ...rest, role: role!, adult: true, terms: true });
      onDone(); // Before the session refreshes, or the app would open Home without the last step.
      return joined;
    });
    setBusy(false);
    if (!p) return set({ step: 3 });
    api.recordArrival('direct').catch(() => {});
    track('sign_up', { method: 'email' });
    track('onboarding_complete', { role: p.role, disciplines: p.disciplines.join(','), interests_count: p.interests.length });
    Saved.clear();
  };
  const nameHint = !f.username ? 'Lowercase letters, numbers and underscores.' : !wellFormed ? 'Use 3 to 20 lowercase letters, numbers or underscores.' : free === undefined ? 'Checking…' : free ? `${f.username} is available.` : `${f.username} is taken.`;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.canvas }}>
      <View accessibilityLabel={`Step ${f.step + 1} of 5`} accessible style={{ flexDirection: 'row', gap: 6, paddingTop: inset.top + 16, paddingHorizontal: 16, paddingBottom: 12 }}>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= f.step ? C.green : C.line }} />)}</View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {f.step === 0 && <><Title>What brings you to KALA?</Title><View style={{ gap: 12 }}>{(Object.keys(BLURB) as Role[]).map((r) => { const on = f.role === r; return (
          <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => set({ role: r })} style={{ borderRadius: 16, borderWidth: 1, padding: 18, borderColor: on ? C.green : C.edge, backgroundColor: on ? C.green : C.surface }}><T size={20} w={600} color={on ? '#fff' : C.ink}>{ROLES[r]}</T><T color={on ? C.greenSoft : C.muted}>{BLURB[r]}</T></Pressable>); })}</View></>}
        {f.step === 1 && <><Title sub="Choose at least one. They can be things you make or things you love.">Which art forms are yours?</Title><Chips>{DISCIPLINES.map((d) => <Chip key={d} label={d} on={f.disciplines.includes(d)} onPress={() => set({ disciplines: flip(f.disciplines, d) })} />)}</Chips></>}
        {f.step === 2 && <><Title sub={`Choose at least 5. This is how KALA makes your first introductions. ${f.interests.length} chosen.`}>What do you keep coming back to?</Title><Chips>{INTERESTS.map((d) => <Chip key={d} label={d} on={f.interests.includes(d)} onPress={() => set({ interests: flip(f.interests, d) })} />)}</Chips></>}
        {f.step === 3 && <><Title>How should people know you?</Title><View style={{ gap: 18 }}>
          <Field label="Name"><Input accessibilityLabel="Name" autoComplete="name" maxLength={60} value={f.displayName} onChangeText={(displayName) => set({ displayName })} /></Field>
          <Field label="Username" hint={<T size={14} accessibilityLiveRegion="polite" color={wellFormed && free === false ? C.danger : wellFormed && free ? C.green : C.muted} style={{ marginTop: 6 }}>{nameHint}</T>}><Input accessibilityLabel="Username" autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={20} value={f.username} onChangeText={(v) => set({ username: v.toLowerCase().trim() })} /></Field>
          <Field label="About you (optional)"><Input accessibilityLabel="About you" rows={3} maxLength={300} value={f.bio} onChangeText={(bio) => set({ bio })} /></Field>
          <Field label="City (optional)"><Input accessibilityLabel="City" maxLength={60} placeholder="Hyderabad" value={f.city} onChangeText={(city) => set({ city })} /></Field>
          <Check on={f.showCity} onChange={(showCity) => set({ showCity })}>Show my city on my profile and use it to suggest people nearby</Check>
        </View></>}
        {f.step === 4 && <><Title>Before you come in</Title>
          <Check on={adult} onChange={setAdult}>I’m 18 or older.</Check>
          <Check on={terms} onChange={setTerms}>I accept the <Go onPress={() => nav.navigate('Legal', { page: 'terms' })}>Terms</Go>, the <Go onPress={() => nav.navigate('Legal', { page: 'privacy' })}>Privacy notice</Go> and the <Go onPress={() => nav.navigate('Legal', { page: 'guidelines' })}>Community Guidelines</Go>.</Check></>}
      </ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16, paddingBottom: inset.bottom + 16, borderTopWidth: 1, borderColor: C.line }}>
        {f.step ? <Button look="bare" label="Back" onPress={() => set({ step: f.step - 1 })} /> : <Button look="bare" label="Sign out" onPress={() => act(() => api.signOut())} />}
        <Button disabled={!ready} busy={busy} label={f.step === 4 ? 'Enter KALA' : 'Continue'} onPress={() => (f.step === 4 ? finish() : set({ step: f.step + 1 }))} />
      </View>
    </KeyboardAvoidingView>
  );
}

export function MeetPeople({ onDone }: { onDone: () => void }) {
  const inset = useSafeAreaInsets();
  // Keep the same people on screen while some are being followed.
  const first = useQuery({ queryKey: ['first-people'], queryFn: async () => (await api.discoverArtists({})).slice(0, 6).map((a) => a.username), staleTime: Infinity, gcTime: 0, refetchOnMount: false });
  const names = useRef<string[]>(undefined);
  names.current ??= first.data;
  const all = useQuery({ queryKey: ['meet'], enabled: !!first.data, gcTime: 0, queryFn: () => Promise.all(names.current!.map((u) => api.profile(u))) });
  return (
    <View style={{ flex: 1, backgroundColor: C.canvas }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: inset.top + 24 }}>
        <Title sub="Follow anyone who interests you, or skip this and look around first.">A few people you might get along with</Title>
        <Load q={all}>{(people) => <People people={people} onboarding />}</Load>
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: inset.bottom + 16, borderTopWidth: 1, borderColor: C.line }}><Button label="Continue to KALA" onPress={onDone} /></View>
    </View>
  );
}
