import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Brush, Heart, Lightbulb, MessageCircleQuestion, Smile, UserPlus, Waves } from 'lucide-react-native';
import { FEELINGS, type ArtistCard, type ConnectionReason, type Feeling, type WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { firstName, helloAfter } from '@kala/business-logic';
import { api, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { FollowButton } from './cards';
import { T } from './text';
import { Avatar, Button, Input, Picture, Sheet, type Icon } from './ui';

export const FEELING_ICONS: Record<Feeling, Icon> = { moved: Heart, smile: Smile, calm: Waves, think: Lightbulb, create: Brush };
const SHORT: Record<Feeling, string> = { moved: 'Moved me', smile: 'Made me smile', calm: 'Calmed me', think: 'Made me think', create: 'Want to create' };
const ALL = Object.keys(FEELINGS) as Feeling[];

/** One tap says how it felt. A second tap takes it back. */
export function Feelings({ w }: { w: WorkDetail }) {
  const { act } = useAct(), gate = useGate();
  return (
    <View accessibilityLabel="How did it make you feel?" style={{ flexDirection: 'row', paddingHorizontal: 8 }}>{ALL.map((f) => { const I = FEELING_ICONS[f], on = w.feeling === f; return (
      <Pressable key={f} accessibilityRole="button" accessibilityLabel={FEELINGS[f]} accessibilityState={{ selected: on }} onPress={() => gate(() => { if (!on) track('feeling', { feeling: f }); act(() => api.setFeeling(w.id, on ? null : f)); })} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
        <View style={[s.round, on && { backgroundColor: C.main }]}><I size={24} color={on ? C.night : C.ink} /></View>
        <T center size={13} w={on ? 700 : 500} color={on ? C.main : C.deep} numberOfLines={2} maxFontSizeMultiplier={1.15} style={{ lineHeight: 16 }}>{SHORT[f]}</T>
      </Pressable>); })}</View>
  );
}
/** What everyone felt, most common first. */
export const Felt = ({ w }: { w: WorkDetail }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[...w.feelings].sort((a, b) => b.count - a.count).map(({ feeling, count }) => { const I = FEELING_ICONS[feeling]; return <View key={feeling} style={s.felt}><I size={18} color={C.main} /><T w={600}>{FEELINGS[feeling]}</T><T color={C.muted}>{count}</T></View>; })}</View>
);

const Words = ({ who, children, bright }: { who: string; children: string; bright?: boolean }) => (
  <View style={{ borderRadius: 20, padding: 18, gap: 4, backgroundColor: bright ? C.main : C.soft }}><T size={15} w={600} color={bright ? C.night : C.muted}>{who}</T><T head size={21} color={bright ? C.night : C.ink} style={{ lineHeight: 28 }}>{children}</T></View>
);
/** The viewer's words and the artist's, beside each other. */
export const Both = ({ w }: { w: WorkDetail }) => (
  <View style={{ gap: 10 }}><Words who="You saw">{w.myView!.body}</Words>{w.meaning ? <Words bright who={`${firstName(w.owner)} meant`}>{w.meaning}</Words> : <T color={C.muted}>{firstName(w.owner)} hasn’t said what it means to them. Your view stands on its own.</T>}</View>
);

const STARTS = ['It reminds me of ', 'I notice ', 'It feels like '];
/** The moment both sides meet: the viewer says what they saw, and only then reads what the artist meant. */
export function ViewSheet({ w, onClose }: { w: WorkDetail; onClose: () => void }) {
  const { act } = useAct(), [body, setBody] = useState(''), [busy, setBusy] = useState(false), name = firstName(w.owner);
  if (w.myView) return <Sheet title={w.meaning ? 'Two ways to see it' : 'Your view is shared'} onClose={onClose}><Both w={w} /><Reach w={w} onGone={onClose} /></Sheet>;
  const send = async () => {
    setBusy(true);
    if (await act(async () => { await api.shareView(w.id, body); return true; })) track('view_share', { from: 'work' });
    setBusy(false);
  };
  return (
    <Sheet title="What did you see in this?" onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>{w.thumbUrl && <Picture uri={w.thumbUrl} style={{ width: 74, height: 74, borderRadius: 12 }} />}<T style={{ flex: 1 }} color={C.deep}>There’s no wrong answer. {w.hasMeaning ? `Say yours first, then read what ${name} meant.` : `${name} would love to know.`}</T></View>
      <Input accessibilityLabel="What did you see in this?" autoFocus rows={4} maxLength={1000} placeholder="In your own words" value={body} onChangeText={setBody} style={{ fontSize: 19 }} />
      {!body.trim() && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{STARTS.map((x) => <Button key={x} look="soft" label={`${x.trim()}…`} onPress={() => setBody(x)} />)}</View>}
      <Button big wide busy={busy} disabled={body.trim().length < 2} label={w.hasMeaning ? `Share, and see what ${name} meant` : 'Share what I saw'} onPress={send} />
    </Sheet>
  );
}

/** After sharing a view: a way to stay in touch with the person behind the work. */
export function Reach({ w, onGone }: { w: WorkDetail; onGone?: () => void }) {
  const { data: me } = useSession(), nav = useNav(), { act } = useAct(), [hello, setHello] = useState(false);
  const { data: p } = useScreenQuery({ queryKey: ['profile', w.owner.username, me?.id], queryFn: () => api.profile(w.owner.username), enabled: !!me?.onboarded });
  const { data: t } = useScreenQuery({ queryKey: ['theatre', w.theatreId, me?.id], queryFn: () => api.theatre(w.theatreId!), enabled: !!w.theatreId && !!me?.onboarded });
  if (!p || p.isMe) return null;
  return (
    <View style={{ borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 16, gap: 14 }}>
      <Pressable accessibilityRole="link" onPress={() => { onGone?.(); nav.push('Profile', { username: p.username }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar person={p} size={50} /><View style={{ flex: 1 }}><T size={18} w={600}>{p.displayName}</T><T color={C.muted} numberOfLines={2}>{p.reasons[0] ?? p.disciplines.slice(0, 2).join(', ')}</T></View></Pressable>
      <View style={{ flexDirection: 'row', gap: 10 }}><FollowButton person={p} source="work" look="primary" wide />{p.connection === 'none' ? <Button look="quiet" label="Say hello" onPress={() => setHello(true)} style={{ flex: 1 }} /> : p.connection === 'outgoing' ? <T center color={C.muted} style={{ flex: 1, alignSelf: 'center' }}>Hello sent</T> : p.connection === 'connected' ? <Button look="quiet" label="Message" onPress={() => { onGone?.(); nav.push('Conversation', { username: p.username }); }} style={{ flex: 1 }} /> : null}</View>
      {t && !t.role && !t.needsInvite && (!t.partOf || t.partOf.joined || !t.partOf.needsInvite) && <Button wide look="soft" icon={UserPlus} label={`Join ${t.name}`} onPress={async () => { if (await act(async () => { await api.joinTheatre(t.id); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: false }); }} />}
      {hello && <HelloSheet person={p} reason="I like your work" hello={me ? helloAfter(me, p, w.title, w.myView!.body) : ''} source="work" onClose={() => setHello(false)} />}
    </View>
  );
}

/** A hello that's already written. Sending it takes one tap, and changing it is up to the sender. */
export function HelloSheet({ person: p, reason, hello, source, onClose }: { person: ArtistCard; reason: ConnectionReason; hello: string; source: string; onClose: () => void }) {
  const { act } = useAct(), [note, setNote] = useState(hello.slice(0, 300)), [busy, setBusy] = useState(false), name = firstName(p);
  const send = async () => {
    setBusy(true);
    const ok = await act(async () => { await api.requestConnection(p.id, { reason, note }); return true; }, `Sent to ${name}.`);
    setBusy(false);
    if (ok) { track('connection_request_sent', { source, has_intro: !!note.trim() }); onClose(); }
  };
  return (
    <Sheet title={`Say hello to ${name}`} onClose={onClose}>
      <Input accessibilityLabel="Your hello" rows={5} maxLength={300} value={note} onChangeText={setNote} />
      <T size={15} color={C.muted}>Change anything you like. When {name} accepts, you can message each other.</T>
      <Button big wide busy={busy} label="Send hello" onPress={send} />
    </Sheet>
  );
}

/** Asks for the viewer's own view, under a work. */
export const Ask = ({ w, onPress }: { w: WorkDetail; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.ask, { opacity: pressed ? 0.8 : 1 }]}><MessageCircleQuestion size={28} color={C.night} /><View style={{ flex: 1 }}><T head size={20} color={C.night} maxFontSizeMultiplier={1.25}>What did you see in this?</T><T size={15} color="#4d4763" maxFontSizeMultiplier={1.25}>{w.hasMeaning ? `Say yours, then read what ${firstName(w.owner)} meant` : `Tell ${firstName(w.owner)} in your own words`}</T></View></Pressable>
);
export const Quiet = ({ children }: { children: ReactNode }) => <View style={{ borderRadius: 20, backgroundColor: C.surface, padding: 18, gap: 8 }}>{children}</View>;

const s = StyleSheet.create({
  round: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  felt: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 22, backgroundColor: C.soft, paddingHorizontal: 14, minHeight: 44 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 12 },
});
