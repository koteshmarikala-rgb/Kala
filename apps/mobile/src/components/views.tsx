import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Brush, Ellipsis, Flag, Heart, Lightbulb, PenLine, Smile, Trash2, Waves, X } from 'lucide-react-native';
import { FEELINGS, type ArtistCard, type CommentView, type ConnectionReason, type Feeling, type Profile, type WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { firstName, helloAfter } from '@kala/business-logic';
import { api, plural, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { ReportSheet } from './dialogs';
import { Heading, T } from './text';
import { Avatar, Button, IconButton, Input, Menu, Sheet, type Icon } from './ui';

export const FEELING_ICONS: Record<Feeling, Icon> = { moved: Heart, smile: Smile, calm: Waves, think: Lightbulb, create: Brush };
const SHORT: Record<Feeling, string> = { moved: 'Moved me', smile: 'Made me smile', calm: 'Calmed me', think: 'Made me think', create: 'Want to create' };
/** Each feeling has its own light. */
export const FEELING_LIGHT: Record<Feeling, string> = { moved: '#ff7d66', smile: '#f6b022', calm: '#4fc9c0', think: '#b79bff', create: '#7fb2ff' };
const ALL = Object.keys(FEELINGS) as Feeling[];

/** One tap says how it felt. A second tap takes it back. */
function Feelings({ w }: { w: WorkDetail }) {
  const { act } = useAct(), gate = useGate();
  return (
    <View accessibilityLabel="How did it make you feel?" style={{ flexDirection: 'row', paddingHorizontal: 8 }}>{ALL.map((f) => { const I = FEELING_ICONS[f], on = w.feeling === f, light = FEELING_LIGHT[f]; return (
      <Pressable key={f} accessibilityRole="button" accessibilityLabel={FEELINGS[f]} accessibilityState={{ selected: on }} onPress={() => gate(() => { if (!on) track('feeling', { feeling: f }); act(() => api.setFeeling(w.id, on ? null : f)); })} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
        <View style={[s.round, { backgroundColor: on ? light : `${light}2e` }]}><I size={28} color={on ? C.night : light} /></View>
        <T center size={14} w={on ? 700 : 500} color={on ? light : C.deep} numberOfLines={2} maxFontSizeMultiplier={1.15} style={{ lineHeight: 17 }}>{SHORT[f]}</T>
      </Pressable>); })}</View>
  );
}
/** What everyone felt, most common first. */
const Felt = ({ w }: { w: WorkDetail }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[...w.feelings].sort((a, b) => b.count - a.count).map(({ feeling, count }) => { const I = FEELING_ICONS[feeling]; return <View key={feeling} style={s.felt}><I size={18} color={C.main} /><T w={600}>{FEELINGS[feeling]}</T><T color={C.muted}>{count}</T></View>; })}</View>
);

const Words = ({ who, icon: I, children, bright }: { who: string; icon?: Icon; children?: string; bright?: boolean }) => (
  <View style={{ borderRadius: 20, padding: 18, gap: 4, backgroundColor: bright ? C.main : C.soft }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{I && <I size={18} color={bright ? C.night : C.main} />}<T size={15} w={600} color={bright ? C.night : C.muted}>{who}</T></View>{!!children && <T head size={21} color={bright ? C.night : C.ink} style={{ lineHeight: 28 }}>{children}</T>}</View>
);

const STARTS = ['It reminds me of ', 'I notice ', 'It feels like '];
/** The viewer's side, one thing at a time: a feeling, then one question that can be skipped, then what the artist meant. */
export function Feel({ w, asking, onAsk }: { w: WorkDetail; /** The question is open. */ asking: boolean; onAsk: (on: boolean) => void }) {
  const { act } = useAct(), nav = useNav(), gate = useGate(), [body, setBody] = useState(''), [busy, setBusy] = useState(false), name = firstName(w.owner), v = w.myView, last = v?.replies.at(-1);
  if (!w.feeling && !v) return (
    <View style={{ gap: 14 }}><Heading size={23} center>How does it make you feel?</Heading><View style={{ marginHorizontal: -8 }}><Feelings w={w} /></View></View>
  );
  const felt = w.feeling && <View style={{ flexDirection: 'row' }}><Pressable accessibilityRole="button" accessibilityLabel={`${SHORT[w.feeling]}. Change`} onPress={() => act(() => api.setFeeling(w.id, null))} style={[s.felt, { backgroundColor: FEELING_LIGHT[w.feeling] }]}><Mark f={w.feeling} color={C.night} /><T w={700} color={C.night}>{SHORT[w.feeling]}</T><X size={16} color={C.night} /></Pressable></View>;
  if (!v && asking) {
    const send = () => gate(async () => {
      setBusy(true);
      if (await act(async () => { await api.shareView(w.id, body); return true; })) track('view_share', { from: 'work' });
      setBusy(false);
    });
    return (
      <View style={{ gap: 14 }}>{felt}
        <Heading size={22}>What did you see in this?</Heading>
        <Input accessibilityLabel="What did you see in this?" multiline maxLength={1000} placeholder="One line is enough" value={body} onChangeText={setBody} style={{ fontSize: 19, minHeight: 60 }} />
        {!body.trim() && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{STARTS.map((x) => <Button key={x} look="soft" label={`${x.trim()}…`} onPress={() => setBody(x)} />)}</View>}
        <View style={{ flexDirection: 'row', gap: 10 }}><Button big look="quiet" label="Skip" onPress={() => onAsk(false)} style={{ flex: 1 }} /><Button big busy={busy} disabled={body.trim().length < 2} label={`Tell ${name}`} onPress={send} style={{ flex: 2 }} /></View>
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {last && last.authorId !== v!.authorId && <T head size={22}>{name} answered you</T>}
      {v ? <Exchange v={v} w={w} feeling={w.feeling} /> : felt}
      {w.meaning ? <Words bright who={`What it means to ${name}`}>{w.meaning}</Words> : w.hasMeaning ? <Words who={`What it means to ${name}`}>It opens when you say what you saw.</Words> : null}
      {!v && <Button look="quiet" wide label="Say what you saw" onPress={() => onAsk(true)} />}
      {!last && <T center color={C.muted}>{v ? `${name} is told. You’ll hear when they answer.` : `${name} will see how it made you feel.`}</T>}
      {w.feeling === 'create' && !w.hidden && <Button big wide icon={Brush} label="Answer with a piece of your own" onPress={() => gate(() => nav.push('Share', { interpret: w.id }))} />}
    </View>
  );
}
const Mark = ({ f, color = FEELING_LIGHT[f] }: { f: Feeling; color?: string }) => { const I = FEELING_ICONS[f]; return <I size={18} color={color} />; };

const MOST = 4;
/** The artist's side: one card for each person, and the ones still waiting come first. */
export function Answers({ w }: { w: WorkDetail }) {
  const { data: me } = useSession(), [all, setAll] = useState(false), done = (v: CommentView) => v.replies.at(-1)?.authorId === me?.id, waiting = w.views.filter((v) => !done(v)).length;
  // Cards stay where they were on opening, so that answering one doesn't move it away.
  const [first] = useState(() => [...w.views].sort((a, b) => Number(done(a)) - Number(done(b))).map((v) => v.id)), at = (v: CommentView) => first.indexOf(v.id);
  const views = [...w.views].sort((a, b) => at(a) - at(b)), most = all ? views.length : MOST, quiet = w.felt ?? []; // Missing until the database has them.
  if (!w.viewCount && !w.feelings.length) return <Quiet><T size={18} w={600}>It’s on the canvas</T><T color={C.muted}>When someone feels something, you’ll see it here.</T></Quiet>;
  return (
    <View style={{ gap: 12 }}>
      <Heading size={22}>{waiting ? `${plural(waiting, 'person is', 'people are')} waiting to hear from you` : 'What people saw'}</Heading>
      {views.slice(0, most).map((v) => <Exchange key={v.id} v={v} w={w} feeling={v.feeling ?? null} artist />)}
      {views.length > most && <Button look="quiet" wide label={`See all ${views.length}`} onPress={() => setAll(true)} />}
      {quiet.length > 0 ? quiet.slice(0, 6).map(({ person: p, feeling }) => <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar person={p} size={36} /><T style={{ flex: 1 }}><T w={600}>{p.displayName}</T> {THEY[feeling]}</T><Mark f={feeling} /></View>) : !views.length && <Felt w={w} />}
    </View>
  );
}
const THEY: Record<Feeling, string> = { moved: 'was moved', smile: 'smiled', calm: 'felt calm', think: 'is still thinking', create: 'wants to create' };

const QUICK = ['Thank you', 'You saw it', 'Tell me more'];
/** What one person saw, and the talk that grows from it. Whoever's turn it is can answer right here. */
function Exchange({ v, w, feeling, artist }: { v: CommentView; w: WorkDetail; feeling: Feeling | null; artist?: boolean }) {
  const { data: me } = useSession(), { act } = useAct(), nav = useNav(), [body, setBody] = useState(''), [writing, setWriting] = useState(false), [busy, setBusy] = useState(false), [open, setOpen] = useState<'menu' | 'report' | null>(null);
  const last = v.replies.at(-1), other = artist ? v.author : w.owner, myTurn = artist ? last?.authorId !== me?.id : !!last && last.authorId !== me?.id, name = firstName(other);
  const send = async (words: string) => {
    setBusy(true);
    if (await act(async () => { await api.addComment(w.id, words, v.id); return true; }, `${name} is told.`)) { track('comment', { is_reply: true }); setBody(''); setWriting(false); }
    setBusy(false);
  };
  return (
    <View style={{ borderRadius: 20, backgroundColor: C.soft, padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: v.author.username })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>{artist && <Avatar person={v.author} size={44} />}<View style={{ flex: 1 }}><T w={600} color={artist ? C.ink : C.muted}>{artist ? v.author.displayName : 'You saw'}</T>{feeling && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Mark f={feeling} /><T size={15} color={FEELING_LIGHT[feeling]}>{artist ? THEY[feeling] : SHORT[feeling]}</T></View>}</View></Pressable>
        <IconButton label={artist ? `More about what ${v.author.displayName} saw` : 'More about what you saw'} icon={Ellipsis} color={C.muted} onPress={() => setOpen('menu')} />
      </View>
      <T head size={21} style={{ lineHeight: 28 }}>{v.body}</T>
      {v.replies.map((r) => <View key={r.id} style={{ borderLeftWidth: 3, borderColor: r.authorId === me?.id ? C.edge : C.main, paddingLeft: 12 }}><T size={15} color={C.muted}>{r.authorId === me?.id ? 'You' : firstName(r.author)}</T><T size={18}>{r.body}</T></View>)}
      {myTurn && (artist && !writing ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{QUICK.map((q) => <Button key={q} look="white" busy={busy} label={q} accessibilityLabel={`${q}, to ${v.author.displayName}`} onPress={() => send(q)} />)}<Button look="quiet" icon={PenLine} label="Write" accessibilityLabel={`Write to ${v.author.displayName}`} onPress={() => setWriting(true)} /></View>
        : <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}><Input accessibilityLabel={`Write back to ${name}`} multiline autoFocus={writing} maxLength={1000} placeholder={`Write back to ${name}`} value={body} onChangeText={setBody} style={{ flex: 1 }} /><Button busy={busy} disabled={!body.trim()} label="Send" onPress={() => send(body)} /></View>)}
      {!!last && !myTurn && <Talk to={other} w={w} saw={v.body} artist={artist} />}
      {open === 'menu' && <Menu title="What was seen" onClose={() => setOpen(null)} items={[...(v.authorId !== me?.id ? [{ label: 'Report', icon: Flag, onPress: () => setOpen('report') }] : []), ...(v.authorId === me?.id || w.ownerId === me?.id ? [{ label: 'Delete', icon: Trash2, danger: true, onPress: () => act(() => api.deleteComment(v.id), 'Deleted.') }] : [])]} />}
      {open === 'report' && <ReportSheet type="comment" id={v.id} what="this" onClose={() => setOpen(null)} />}
    </View>
  );
}
/** Once both have said something, they can carry on in private. */
function Talk({ to, w, saw, artist }: { to: Profile; w: WorkDetail; saw: string; artist?: boolean }) {
  const { data: me } = useSession(), nav = useNav(), [hello, setHello] = useState(false);
  const { data: p } = useScreenQuery({ queryKey: ['profile', to.username, me?.id], queryFn: () => api.profile(to.username) });
  if (!me || !p || p.isMe) return null;
  if (p.connection === 'outgoing') return <T size={15} color={C.muted}>You asked {firstName(p)} to talk in private.</T>;
  const go = () => p.connection === 'connected' ? nav.push('Conversation', { username: p.username }) : p.connection === 'incoming' ? nav.navigate('Connections') : setHello(true);
  return <>
    <T accessibilityRole="button" color={C.main} w={600} onPress={go} style={{ paddingVertical: 8 }}>Talk with {firstName(p)} in private</T>
    {hello && <HelloSheet person={p} reason={artist ? 'I want to collaborate' : 'I like your work'} hello={artist ? `Hi ${firstName(p)}, what you saw in “${w.title}” stayed with me. I’d love to talk more.` : helloAfter(me, p, w.title, saw)} source="work" onClose={() => setHello(false)} />}
  </>;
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

export const Quiet = ({ children }: { children: ReactNode }) => <View style={{ borderRadius: 20, backgroundColor: C.surface, padding: 18, gap: 8 }}>{children}</View>;

const s = StyleSheet.create({
  round: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  felt: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 22, backgroundColor: C.soft, paddingHorizontal: 14, minHeight: 44 },
});
