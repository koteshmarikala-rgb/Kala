import { useEffect, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, demo, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { Check } from 'lucide-react-native';
import { Logo } from '../components/Logo';
import { Cover } from '../components/cards';
import { Go, Heading, T } from '../components/text';
import { Button, Field, Input, Notice, Page, Row, Title } from '../components/ui';

export const LEGAL = [['guidelines', 'Community Guidelines'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['ai', 'AI and your work'], ['grievance', 'Raise a concern']] as const;
export function LegalLinks() {
  const nav = useNav();
  return <Row style={{ justifyContent: 'center', columnGap: 18 }}>{LEGAL.map(([page, label]) => <T key={page} accessibilityRole="link" size={15} color={C.muted} onPress={() => nav.navigate('Legal', { page })} style={{ paddingVertical: 8 }}>{label}</T>)}</Row>;
}

const WALL_FROM = 6; // With fewer works than this, the logo's own art fills the stage.
const PROMISES = ['Free to join, whether you make things or love what others make.', 'Your work stays yours. KALA never trains AI on it.', 'Real people read every report.'];

/** One screen: what KALA is, a way in, and two things to look at first. */
export function Landing() {
  const nav = useNav(), inset = useSafeAreaInsets(), { act } = useAct(), { data } = useScreenQuery({ queryKey: ['featured'], queryFn: () => api.featured() }), hung = data?.works.filter((w) => w.thumbUrl) ?? [];
  const tall = Math.min(380, Math.max(220, useWindowDimensions().height * 0.38));
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.canvas }} contentContainerStyle={{ paddingBottom: inset.bottom + 24 }}>
      <View style={{ height: tall + inset.top, backgroundColor: '#231b52', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {hung.length >= WALL_FROM ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', gap: 5 }}>{[0, 1, 2].map((col) => <View key={col} style={{ flex: 1, gap: 5, marginTop: col === 1 ? -60 : 0 }}>{hung.slice(0, 9).filter((_, i) => i % 3 === col).map((w) => <View key={w.id} style={{ height: 170, overflow: 'hidden' }}><Cover work={w} mini /></View>)}</View>)}</View>
          : data && <View style={{ marginTop: inset.top }}><Logo square height={Math.min(tall - 60, 260)} /></View>}
      </View>
      <View style={{ padding: 24, gap: 12 }}>
        <Logo height={38} />
        <Heading size={36} style={{ marginTop: 8 }}>A theatre for creativity</Heading>
        <T size={18} color={C.muted}>Share what you make, or enjoy what others make, with your university, your city and your friends.</T>
        <Button wide label="Join or sign in" onPress={() => nav.navigate('SignIn')} style={{ minHeight: 54, borderRadius: 27, marginTop: 10 }} />
        <View style={{ flexDirection: 'row', gap: 10 }}><Button look="quiet" label="Theatres" style={{ flex: 1 }} onPress={() => nav.navigate('AllTheatres')} /><Button look="quiet" label="Watch" style={{ flex: 1 }} onPress={() => nav.navigate('Watch')} /></View>
        {demo && <Button look="soft" wide label="Look around as Ananya" onPress={() => act(() => demo!.actAs('ananya'), 'You are now Ananya, a sample photographer.')} />}
        <View style={{ gap: 10, marginTop: 20 }}>{PROMISES.map((p) => <View key={p} style={{ flexDirection: 'row', gap: 10 }}><Check size={20} color={C.green} /><T style={{ flex: 1 }}>{p}</T></View>)}</View>
        <View style={{ marginTop: 16 }}><LegalLinks /></View>
      </View>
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
