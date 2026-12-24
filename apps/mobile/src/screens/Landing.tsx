import { useEffect, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, demo, useAct, useScreenQuery, useSession } from '../lib/app';
import { sampleEmail } from '../lib/backend';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { Check } from 'lucide-react-native';
import { Logo } from '../components/Logo';
import { asPieces, Quilt } from '../components/canvas';
import { Go, Heading, T } from '../components/text';
import { Button, Field, Input, Notice, Page, Row, Title } from '../components/ui';

export const LEGAL = [['guidelines', 'Community Guidelines'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['ai', 'AI and your work'], ['grievance', 'Raise a concern']] as const;
export function LegalLinks() {
  const nav = useNav();
  return <Row style={{ justifyContent: 'center', columnGap: 18 }}>{LEGAL.map(([page, label]) => <T key={page} accessibilityRole="link" size={15} color={C.muted} onPress={() => nav.navigate('Legal', { page })} style={{ paddingVertical: 8 }}>{label}</T>)}</Row>;
}

const PROMISES = ['Free, whether you make things or love what others make.', 'Your work stays yours. KALA never trains AI on it.', 'Real people read every report.'];

/** The first thing a visitor sees: a real canvas, what KALA is, and one way in. */
export function Landing() {
  const nav = useNav(), inset = useSafeAreaInsets(), { width, height } = useWindowDimensions(), { data } = useScreenQuery({ queryKey: ['featured'], queryFn: () => api.featured() }), works = data?.works ?? [], tall = Math.max(300, height * 0.5);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.canvas }} contentContainerStyle={{ paddingBottom: inset.bottom + 24 }}>
      <View style={{ height: tall + inset.top, overflow: 'hidden', alignItems: 'center', justifyContent: works.length < 6 ? 'center' : 'flex-start', backgroundColor: '#231b52' }}>
        {works.length >= 6 ? <Quilt pieces={asPieces(works.filter((w) => w.thumbUrl || w.mediaKind === 'text'))} wide={width} max={tall + inset.top} onOpen={(p) => nav.push('Work', { id: p.id })} /> : data && <Logo square height={Math.min(tall - 60, 260)} />}
      </View>
      <View style={{ padding: 22, gap: 12 }}>
        <Logo height={34} />
        <Heading size={36} style={{ lineHeight: 41, marginTop: 4 }}>Make it. Feel it. Say what you saw.</Heading>
        <T size={18} color={C.muted}>Every day, people here make one artwork together. Add your piece, or tell someone what theirs means to you.</T>
        <Button big wide label="Join or sign in" onPress={() => nav.navigate('SignIn')} style={{ marginTop: 6 }} />
        <Button look="quiet" big wide label="See the theatres" onPress={() => nav.navigate('AllTheatres')} />
        <View style={{ gap: 10, marginTop: 14 }}>{PROMISES.map((p) => <View key={p} style={{ flexDirection: 'row', gap: 10 }}><Check size={20} color={C.main} /><T style={{ flex: 1 }}>{p}</T></View>)}</View>
        <View style={{ marginTop: 10 }}><LegalLinks /></View>
      </View>
    </ScrollView>
  );
}

/** Set when an emailed link couldn't be used, so the sign-in page can say why. */
export const trouble: { text: string | null } = { text: null };

export function SignIn({ navigation: nav }: Props<'SignIn'>) {
  const [email, setEmail] = useState(sampleEmail), [sent, setSent] = useState(''), [busy, setBusy] = useState(false), [problem] = useState(trouble.text);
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
