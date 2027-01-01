import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, demo, useAct, useScreenQuery, useSession } from '../lib/app';
import { sampleEmail } from '../lib/backend';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { Check, Mail } from 'lucide-react-native';
import { Logo } from '../components/Logo';
import { asPieces, Quilt } from '../components/canvas';
import { Go, Heading, T } from '../components/text';
import { Scrim } from '../components/light';
import { Bar, Beam } from '../components/shown';
import { credit } from '@kala/business-logic';
import { Button, Field, Input, Notice, Page, Picture, Row, Title } from '../components/ui';

export const LEGAL = [['guidelines', 'Community Guidelines'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['ai', 'AI and your work'], ['grievance', 'Raise a concern']] as const;
export function LegalLinks() {
  const nav = useNav();
  return <Row style={{ justifyContent: 'center', columnGap: 18 }}>{LEGAL.map(([page, label]) => <T key={page} accessibilityRole="link" size={15} color={C.muted} onPress={() => nav.navigate('Legal', { page })} style={{ paddingVertical: 8 }}>{label}</T>)}</Row>;
}

const PROMISES = ['Free, whether you make things or love what others make.', 'Your work stays yours. KALA never trains AI on it.', 'Real people read every report.'];

/** The first thing a visitor sees: a real canvas, what KALA is, and one way in. */
export function Landing() {
  useGoogle(); // Asked early, so that the sign-in page is ready when it opens.
  const nav = useNav(), inset = useSafeAreaInsets(), { width, height } = useWindowDimensions(), { data } = useScreenQuery({ queryKey: ['featured'], queryFn: () => api.featured() }), works = data?.works ?? [], tall = Math.round(height * 0.66), one = works.find((w) => w.thumbUrl);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.canvas }} contentContainerStyle={{ paddingBottom: inset.bottom + 24 }}>
      <View style={{ minHeight: height, justifyContent: 'flex-end' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: tall, overflow: 'hidden' }}>
          {works.length >= 6 ? <Quilt pieces={asPieces(works.filter((w) => w.thumbUrl || w.mediaKind === 'text'))} wide={width} max={tall} /> : one ? <Picture uri={one.thumbUrl!} style={{ width, height: tall }} /> : data && <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Beam wide={width} /><Logo square height={180} /></View>}
          <Scrim from={0.5} top />
        </View>
        {(works.length >= 6 || one) && <View style={{ position: 'absolute', left: 22, top: inset.top + 14 }}><Logo height={30} /></View>}
        <View style={{ paddingHorizontal: 22, paddingBottom: inset.bottom + 14, gap: 12 }}>
          <Heading size={42} style={{ lineHeight: 46 }}>{'Make it. Feel it.\nSay what you saw.'}</Heading>
          <T size={18} color={C.deep}>Art by the people around you, and a place for yours.</T>
          <Button big wide label="Join or sign in" onPress={() => nav.navigate('SignIn')} style={{ marginTop: 10 }} />
          <Button look="bare" big wide label="Look around first" onPress={() => nav.navigate('AllTheatres')} />
          {works.length < 6 && one && <T center size={14} color={C.muted}>Above: “{one.title}” by {credit(one)}</T>}
        </View>
      </View>
      <View style={{ padding: 22, gap: 12 }}>
        <View style={{ gap: 12 }}>{PROMISES.map((p) => <View key={p} style={{ flexDirection: 'row', gap: 10 }}><Check size={20} color={C.main} /><T style={{ flex: 1 }}>{p}</T></View>)}</View>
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
  const inset = useSafeAreaInsets(), { width, height } = useWindowDimensions(), [byEmail, setByEmail] = useState(false), top = Math.round(height * 0.5), { data: seen } = useScreenQuery({ queryKey: ['featured'], queryFn: () => api.featured() }), still = seen?.works.find((w) => w.thumbUrl)?.thumbUrl;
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
    <View style={{ flex: 1, backgroundColor: C.canvas }}><Page>
      <View style={{ height: inset.top + 50 }} />
      <Title>Check your email</Title>
      <T size={17}>We sent a sign-in link to <T size={17} w={600}>{sent}</T>. Open it on this phone, then tap “Open KALA”. It works once and expires after an hour.</T>
      <T color={C.muted} style={{ marginTop: 12, marginBottom: 24 }}>Nothing after a few minutes? Look in your spam folder.</T>
      <Row><Button look="quiet" busy={busy} label="Send it again" onPress={send} /><Button look="bare" label="Use another address" onPress={() => setSent('')} /></Row>
    </Page><Bar label="Back" /></View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.canvas }}><Page bare>
      <View style={{ height: top, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' }}>{still ? <Picture uri={still} style={[StyleSheet.absoluteFill, { opacity: 0.75 }]} /> : <Beam wide={width} />}<Scrim from={0.3} top /><View style={{ borderRadius: 18, overflow: 'hidden' }}><Logo square height={88} /></View></View>
      <View style={{ paddingHorizontal: 22, paddingTop: 18, paddingBottom: inset.bottom + 24, gap: 16 }}>
        <View style={{ gap: 4 }}><Heading center size={34}>Join or sign in</Heading><T center size={17} color={C.muted}>{!asking && !google ? 'No password. We’ll email you a link.' : 'No password to remember.'}</T></View>
        {problem && <Notice>{problem}</Notice>}
        {/* Keeps its place while KALA finds out, so that nothing moves under a finger. */}
        {asking && <View style={{ height: 58, justifyContent: 'center' }}><ActivityIndicator accessibilityLabel="Loading" color={C.main} /></View>}
        {google && <>
          <Pressable accessibilityRole="button" disabled={busy} onPress={withGoogle} style={({ pressed }) => ({ minHeight: 58, borderRadius: 29, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, opacity: pressed || busy ? 0.7 : 1 })}><GoogleMark /><T size={18} w={600} color="#1f1f1f">Continue with Google</T></Pressable>
          {!demo && <T center size={15} color={C.muted}>Google opens in your browser. Afterwards, tap “Open KALA” to come back here.</T>}
          {!byEmail && <Button look="quiet" big wide icon={Mail} label="Use my email" onPress={() => setByEmail(true)} />}
        </>}
        {/* Also when KALA can't find out about Google. */}
        {!asking && (byEmail || !google) && <>
          <Field label="Email" hint={demo ? 'In this preview nothing is sent. Any address works, even a made-up one.' : undefined}><Input accessibilityLabel="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={send} value={email} onChangeText={setEmail} placeholder="you@example.com" /></Field>
          <Button big wide busy={busy} disabled={!email.trim()} label="Email me a link" onPress={send} /></>}
        <T center size={15} color={C.muted}>For people aged 18 and over. Joining means accepting the <Go size={15} onPress={() => nav.navigate('Legal', { page: 'terms' })}>Terms</Go> and <Go size={15} onPress={() => nav.navigate('Legal', { page: 'guidelines' })}>Community Guidelines</Go>.</T>
      </View>
    </Page><Bar label="Back" /></View>
  );
}
