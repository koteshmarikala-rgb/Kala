import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, demo, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { Logo } from '../components/Logo';
import { ChallengePanel, CollectionList, Cover } from '../components/cards';
import { Go, Heading, T } from '../components/text';
import { Button, Field, Input, Notice, Page, Row, Title } from '../components/ui';

const POINTS = [['Take the stage', 'Share a photo, a song, a film or a few lines, with everyone or just with your theatre.'], ['Join the performance', 'Take on a challenge, or answer someone’s work with your own. Both stay linked and credited.'], ['Be the audience', 'Come to look and listen. You belong here without ever posting a thing.'], ['Build your collection', 'Keep what inspires you, in your own order, and meet people whose taste overlaps with yours.']] as const;
const PROMISES = [['Your work stays yours', 'KALA never trains AI on it and never sells your data. Delete it whenever you like.'], ['Taste, not follower counts', 'Popularity never decides who you’re shown. Shared interests and collections do.'], ['Real people moderate', 'Every report is read by a person who follows written rules.']] as const;
export const LEGAL = [['guidelines', 'Community Guidelines'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['ai', 'AI and your work'], ['grievance', 'Raise a concern']] as const;
export function LegalLinks() {
  const nav = useNav();
  return <Row style={{ justifyContent: 'center', columnGap: 18 }}>{LEGAL.map(([page, label]) => <T key={page} accessibilityRole="link" size={15} color={C.muted} onPress={() => nav.navigate('Legal', { page })} style={{ paddingVertical: 8 }}>{label}</T>)}</Row>;
}

export function Landing() {
  const nav = useNav(), inset = useSafeAreaInsets(), { act } = useAct();
  const { data } = useScreenQuery({ queryKey: ['featured'], queryFn: () => api.featured() });
  const { data: challenges } = useScreenQuery({ queryKey: ['challenges', undefined], queryFn: () => api.challenges() });
  const open = challenges?.filter((c) => c.state === 'open' && !c.theatre) ?? [], hung = data?.works.slice(0, 6) ?? [];
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.canvas }} contentContainerStyle={{ paddingBottom: inset.bottom + 24 }}>
      <View style={{ backgroundColor: C.green, paddingTop: inset.top + 18, paddingHorizontal: 20 }}>
        <Logo height={30} />
        <Heading size={46} color="#fff" style={{ marginTop: 34 }}>A theatre for creativity.</Heading>
        <T size={18} color={C.greenSoft} style={{ marginTop: 14 }}>A shared stage for universities, creative communities and collectives. Create, interpret, collaborate, or simply enjoy the show.</T>
        <View style={{ gap: 10, marginTop: 24 }}>
          <Button look="gold" label="Join or sign in" onPress={() => nav.navigate('SignIn')} />
          <Row style={{ flexWrap: 'nowrap' }}><Button look="dark" label="Theatres" style={{ flex: 1 }} onPress={() => nav.navigate('AllTheatres')} /><Button look="dark" label="Watch" style={{ flex: 1 }} onPress={() => nav.navigate('Watch')} /></Row>
          {demo && <Button look="dark" label="Look around as Ananya" onPress={() => act(() => demo!.actAs('ananya'), 'You are now Ananya, a sample photographer.')} />}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, height: hung.length ? 250 : 34, marginTop: hung.length ? 30 : 0, overflow: 'hidden' }}>
          {hung.length > 0 && [0, 1, 2].map((col) => <View key={col} style={{ flex: 1, gap: 10, marginTop: col === 1 ? -34 : 0 }}>{hung.filter((_, i) => i % 3 === col).map((w) => <View key={w.id} style={{ height: 150, borderRadius: 4, overflow: 'hidden' }}><Cover work={w} mini /></View>)}</View>)}
        </View>
      </View>
      <View style={{ padding: 20, paddingTop: 36, gap: 32 }}>
        {open.map((c) => <ChallengePanel key={c.id} c={c} />)}
        <Heading size={30}>Every person has a place. Every creation has an audience.</Heading>
        {POINTS.map(([t, b]) => <View key={t}><Heading size={21}>{t}</Heading><T size={17} color={C.muted} style={{ marginTop: 4 }}>{b}</T></View>)}
        {!!data?.collections.length && <CollectionList cs={data.collections} />}
      </View>
      <View style={{ backgroundColor: C.terracotta, padding: 24, gap: 22 }}>{PROMISES.map(([t, b]) => <View key={t}><Heading size={21}>{t}</Heading><T size={17} style={{ marginTop: 4 }}>{b}</T></View>)}</View>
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
