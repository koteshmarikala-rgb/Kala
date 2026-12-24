import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { InterpretationPair, TheatreCard } from '@kala/types';
import { api, demo, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C, hang } from '../theme';
import { Logo, Tile } from '../components/Logo';
import { ChallengePanel, CollectionTile, Cover, PairTile, Rail, TheatreTile, VideoTile } from '../components/cards';
import { Go, Heading, T } from '../components/text';
import { Button, Field, Input, Notice, Page, Row, Section, Title } from '../components/ui';

const PALE = 'rgba(255,255,255,0.75)';
const PROMISES = [['Your work stays yours', 'KALA never trains AI on it and never sells your data. Delete it whenever you like.'], ['Taste, not follower counts', 'Popularity never decides who you’re shown. Shared interests and collections do.'], ['Real people moderate', 'Every report is read by a person who follows written rules.']] as const;
export const LEGAL = [['guidelines', 'Community Guidelines'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['ai', 'AI and your work'], ['grievance', 'Raise a concern']] as const;
export function LegalLinks() {
  const nav = useNav();
  return <Row style={{ justifyContent: 'center', columnGap: 18 }}>{LEGAL.map(([page, label]) => <T key={page} accessibilityRole="link" size={15} color={C.muted} onPress={() => nav.navigate('Legal', { page })} style={{ paddingVertical: 8 }}>{label}</T>)}</Row>;
}

/** Four ways in, each with its letter from the logo. */
function Ways({ pair }: { pair?: InterpretationPair }) {
  const nav = useNav();
  const ways: { title: string; text: string; go: string; to: () => void }[] = [
    { title: 'Perform', text: 'Put a photo, a song, a film or a poem on stage, for everyone or just for your theatre.', go: 'Take the stage', to: () => nav.navigate('SignIn') },
    { title: 'Create', text: 'Take on a challenge. One idea, a few days, and any art form you like.', go: 'See the challenges', to: () => nav.navigate('Challenges') },
    { title: 'Interpret', text: 'Answer someone’s work with your own: a dance for a song, a poem for a photo. Both stay linked.', go: pair ? 'See one' : 'Join to try it', to: () => (pair ? nav.push('Work', { id: pair.answer.id }) : nav.navigate('SignIn')) },
    { title: 'Discover', text: 'Come to look, listen and collect. You belong here without ever posting a thing.', go: 'Start watching', to: () => nav.navigate('Watch') },
  ];
  return <View style={{ gap: 14 }}>{ways.map((w, i) => (
    <Pressable key={w.title} accessibilityRole="link" onPress={w.to} style={[{ flexDirection: 'row', borderRadius: 16, backgroundColor: C.surface }, hang]}>
      <View style={{ width: 100, height: 100, borderTopLeftRadius: 16, borderBottomRightRadius: 16, overflow: 'hidden' }}><Tile letter={i as 0 | 1 | 2 | 3} size={100} /></View>
      <View style={{ flex: 1, padding: 14 }}><Heading size={21}>{w.title}</Heading><T color={C.muted} style={{ marginTop: 2 }}>{w.text}</T><T w={500} color={C.green} style={{ marginTop: 8, textDecorationLine: 'underline' }}>{w.go}</T></View>
    </Pressable>))}</View>;
}

/** A visitor's quickest reason to join is finding their own university or city here. */
function FindTheatre({ theatres }: { theatres: TheatreCard[] }) {
  const [find, setFind] = useState(''), nav = useNav();
  const word = find.trim().toLowerCase(), found = theatres.filter((t) => `${t.name} ${t.city}`.toLowerCase().includes(word)), none = !!word && !found.length;
  return (
    <View style={{ backgroundColor: C.ink, paddingHorizontal: 20, paddingVertical: 40, gap: 18 }}>
      <Heading size={30} color="#fff">Is your university here?</Heading>
      <T size={17} color={PALE}>Each university, company, city or group of friends can have its own theatre, with its own people, stages and challenges.</T>
      {theatres.length > 3 && <Input accessibilityLabel="Find a theatre by name or city" placeholder="Name or city" value={find} onChangeText={setFind} />}
      {found.slice(0, 3).map((t) => <TheatreTile key={t.id} t={t} ring />)}
      <T accessibilityLiveRegion="polite" color={PALE}>{none ? `No theatre matches “${find.trim()}” yet.` : 'Can’t see yours? Any member can open one.'}</T>
      <Row><Button look="gold" label={none ? 'Open the first one' : 'Open a theatre'} onPress={() => nav.navigate('AllTheatres')} /></Row>
    </View>
  );
}

const WALL_FROM = 6; // With fewer works than this, the logo's own art fills the stage.

export function Landing() {
  const nav = useNav(), inset = useSafeAreaInsets(), { act } = useAct();
  const { data } = useScreenQuery({ queryKey: ['featured'], queryFn: () => api.featured() });
  const { data: challenges } = useScreenQuery({ queryKey: ['challenges', undefined], queryFn: () => api.challenges() });
  const { data: theatres } = useScreenQuery({ queryKey: ['theatres', undefined], queryFn: () => api.theatres() });
  const { data: videos } = useScreenQuery({ queryKey: ['videos', undefined], queryFn: () => api.videos() });
  const open = challenges?.filter((c) => c.state === 'open') ?? [], main = open.find((c) => !c.theatre) ?? open[0], hung = data?.works ?? [];
  const pairs = hung.flatMap((answer): InterpretationPair[] => { const original = hung.find((w) => w.id === answer.interprets?.id); return original ? [{ original, answer }] : []; });
  const pad = { paddingHorizontal: 16 };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: C.canvas }} contentContainerStyle={{ paddingBottom: inset.bottom + 24 }}>
      <View style={{ backgroundColor: C.green, paddingTop: inset.top + 18, paddingHorizontal: 20 }}>
        <Logo height={30} />
        <Heading size={46} color="#fff" style={{ marginTop: 34 }}>A theatre for creativity.</Heading>
        <T size={18} color={C.greenSoft} style={{ marginTop: 14 }}>A shared stage for universities, creative communities and collectives. Create, interpret, collaborate, or simply enjoy the show.</T>
        <View style={{ gap: 10, marginTop: 24 }}>
          <Button look="gold" label="Join or sign in" onPress={() => nav.navigate('SignIn')} />
          <Row style={{ flexWrap: 'nowrap' }}><Button look="dark" label="Theatres" style={{ flex: 1 }} onPress={() => nav.navigate('AllTheatres')} /><Button look="dark" label="Watch" style={{ flex: 1 }} onPress={() => nav.navigate('Watch')} /></Row>
          {demo && <Button look="dark" label="Look around as Ananya" onPress={() => act(() => demo!.actAs('ananya'), 'You are now Ananya, a sample photographer.')} />}
        </View>
        {hung.length >= WALL_FROM ? <View style={{ flexDirection: 'row', gap: 10, height: 250, marginTop: 30, overflow: 'hidden' }}>{[0, 1, 2].map((col) => <View key={col} style={{ flex: 1, gap: 10, marginTop: col === 1 ? -34 : 0 }}>{hung.slice(0, 6).filter((_, i) => i % 3 === col).map((w) => <View key={w.id} style={{ height: 150, borderRadius: 4, overflow: 'hidden' }}><Cover work={w} mini /></View>)}</View>)}</View>
          : <View style={{ height: 250, marginVertical: 34, alignItems: 'center' }}>{data && <View style={{ borderRadius: 24, overflow: 'hidden' }}><Logo square height={250} /></View>}</View>}
      </View>
      <View style={{ ...pad, paddingVertical: 36, gap: 28 }}>
        {main && <View><ChallengePanel c={main} />{open.length > 1 && <Go onPress={() => nav.navigate('Challenges')} style={{ paddingVertical: 12 }}>See all {open.length} challenges running now</Go>}</View>}
        <Heading size={30}>Every person has a place. Every creation has an audience.</Heading>
        <Ways pair={pairs[0]} />
      </View>
      {theatres && <FindTheatre theatres={theatres} />}
      <View style={{ ...pad, paddingTop: 36 }}>
        <Section title="One work, answered with another" show={pairs.length}><Rail width={310}>{pairs.slice(0, 2).map((p) => <PairTile key={p.answer.id} pair={p} />)}</Rail></Section>
        <Section title="Now showing" show={(videos?.length ?? 0) >= 3 ? 1 : 0} more={() => nav.navigate('Watch')}><Rail width={270}>{(videos ?? []).slice(0, 3).map((v) => <VideoTile key={v.id} v={v} />)}</Rail></Section>
        <Section title="Collections, ranked by people who love them" show={data?.collections.length ?? 0}><Rail width={270}>{(data?.collections ?? []).slice(0, 4).map((c) => <CollectionTile key={c.id} c={c} />)}</Rail></Section>
      </View>
      <View style={{ backgroundColor: C.terracotta, padding: 24, gap: 22 }}>{PROMISES.map(([t, b]) => <View key={t}><Heading size={21}>{t}</Heading><T size={17} style={{ marginTop: 4 }}>{b}</T></View>)}</View>
      <View style={{ padding: 24, paddingTop: 48, alignItems: 'center' }}><Heading center size={36}>Where art comes alive</Heading><T center size={17} color={C.muted} style={{ marginTop: 10, marginBottom: 20 }}>Free to join, whether you make things or love what others make.</T><Button label="Join KALA" onPress={() => nav.navigate('SignIn')} /></View>
      <View style={{ padding: 20 }}><LegalLinks /></View>
    </ScrollView>
  );
}

/** Set when an emailed link couldn't be used, so the sign-in page can say why. */
export const trouble: { text: string | null } = { text: null };

export function SignIn({ navigation: nav }: Props<'SignIn'>) {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(''), [busy, setBusy] = useState(false), [problem] = useState(trouble.text);
  const { act } = useAct(), { data: me } = useSession();
  useEffect(() => { trouble.text = null; }, []);
  useEffect(() => { if (me && nav.canGoBack()) nav.popTo('Start'); }, [me, nav]);
  const send = async () => {
    setBusy(true);
    if (await act(() => api.signIn(email, '')) === 'check_email') setSent(email.trim());
    setBusy(false);
  };
  if (sent) return (
    <Page>
      <Title>Check your email</Title>
      <T size={17}>We sent a sign-in link to <T size={17} w={600}>{sent}</T>. Open it on this phone, then tap “Open KALA”. It works once and expires after an hour.</T>
      <T color={C.muted} style={{ marginTop: 12, marginBottom: 24 }}>Nothing after a few minutes? Look in your spam folder.</T>
      <Row><Button look="quiet" busy={busy} label="Send it again" onPress={send} /><Button look="bare" label="Use another address" onPress={() => setSent('')} /></Row>
    </Page>
  );
  return (
    <Page>
      <Title sub="No password needed. We’ll email you a link that signs you in.">Join or sign in</Title>
      {problem && <Notice>{problem}</Notice>}
      <View style={{ gap: 16 }}>
        <Field label="Email" hint={demo ? 'In this preview nothing is sent. Any address works, even a made-up one.' : undefined}><Input accessibilityLabel="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={send} value={email} onChangeText={setEmail} placeholder="you@example.com" /></Field>
        <Button wide busy={busy} disabled={!email.trim()} label="Email me a link" onPress={send} />
        <T size={15} color={C.muted}>KALA is for people aged 18 and over. Joining means accepting the <Go size={15} onPress={() => nav.navigate('Legal', { page: 'terms' })}>Terms</Go> and <Go size={15} onPress={() => nav.navigate('Legal', { page: 'guidelines' })}>Community Guidelines</Go>.</T>
      </View>
    </Page>
  );
}
