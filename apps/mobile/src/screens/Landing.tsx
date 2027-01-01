import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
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
  useGoogle(); // Asked early, so that the sign-in page is ready when it opens.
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

const GoogleMark = () => <Svg viewBox="0 0 48 48" width={21} height={21}><Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></Svg>;
const useGoogle = () => useScreenQuery({ queryKey: ['google'], queryFn: () => api.googleReady(), staleTime: 300_000 });
/** How they're joining. Only right while the app stays open, and only used for a count. */
export const joining: { method: 'email' | 'google' } = { method: 'email' };

/** Set when an emailed link couldn't be used, so the sign-in page can say why. */
export const trouble: { text: string | null } = { text: null };

export function SignIn({ navigation: nav }: Props<'SignIn'>) {
  const [email, setEmail] = useState(sampleEmail), [sent, setSent] = useState(''), [busy, setBusy] = useState(false), [problem] = useState(trouble.text);
  const { act } = useAct(), { data: me } = useSession(), { data: google, isPending: asking } = useGoogle();
  const withGoogle = async () => { setBusy(true); joining.method = 'google'; await act(() => api.signInWithGoogle('')); setBusy(false); };
  useEffect(() => { trouble.text = null; }, []);
  useEffect(() => { if (me && nav.canGoBack()) nav.popTo('Start'); }, [me, nav]);
  const send = async () => {
    setBusy(true);
    joining.method = 'email';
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
      <Title sub={google ? 'No password needed.' : 'No password needed. We’ll email you a link that signs you in.'}>Join or sign in</Title>
      {problem && <Notice>{problem}</Notice>}
      <View style={{ gap: 16 }}>
        {/* Keeps its place while KALA finds out, so that nothing moves under a finger. */}
        {asking && <View style={{ height: 54, justifyContent: 'center' }}><ActivityIndicator accessibilityLabel="Loading" color={C.main} /></View>}
        {google && <>
          <Pressable accessibilityRole="button" disabled={busy} onPress={withGoogle} style={({ pressed }) => ({ minHeight: 54, borderRadius: 27, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, opacity: pressed || busy ? 0.7 : 1 })}><GoogleMark /><T size={17} w={600} color="#1f1f1f">Continue with Google</T></Pressable>
          {!demo && <T size={15} color={C.muted}>Google opens in your browser. Afterwards, tap “Open KALA” to come back here.</T>}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 2 }}><View style={{ flex: 1, height: 1, backgroundColor: C.line }} /><T color={C.muted}>or use your email</T><View style={{ flex: 1, height: 1, backgroundColor: C.line }} /></View>
        </>}
        <Field label="Email" hint={demo ? 'In this preview nothing is sent. Any address works, even a made-up one.' : undefined}><Input accessibilityLabel="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={send} value={email} onChangeText={setEmail} placeholder="you@example.com" /></Field>
        <Button wide busy={busy} disabled={!email.trim()} label="Email me a link" onPress={send} />
        <T size={15} color={C.muted}>KALA is for people aged 18 and over. Joining means accepting the <Go size={15} onPress={() => nav.navigate('Legal', { page: 'terms' })}>Terms</Go> and <Go size={15} onPress={() => nav.navigate('Legal', { page: 'guidelines' })}>Community Guidelines</Go>.</T>
      </View>
    </Page>
  );
}
