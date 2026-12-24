import { Fragment, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ArrowUp, X } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import type { CollectionDetail, Profile, ShowcaseCard, ShowcaseDetail, WorkCard, WorkDetail } from '@kala/types';
import type { ShowcaseFields } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, plural, useAct, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C, hang } from '../theme';
import { Cover } from './cards';
import { Day, endOf, midnight } from './dialogs';
import { Go, T } from './text';
import { Avatar, Button, Field, IconButton, Input, Picture, Sheet } from './ui';

const MOST_MAKERS = 5;

/** Everyone a work is by, each leading to their page. `me` reads as "you". */
export function Names({ w, me, color = C.deep, size }: { w: WorkCard; me?: string; color?: string; size?: number }) {
  const nav = useNav(), all = [w.owner, ...w.makers];
  return <>{all.map((p, i) => <Fragment key={p.id}>{i > 0 && (i === all.length - 1 ? ' and ' : ', ')}<T size={size} w={600} color={color} accessibilityRole="link" onPress={() => nav.push('Profile', { username: p.username })}>{p.id === me ? 'you' : p.displayName}</T></Fragment>)}</>;
}

/** Works as small pictures to choose from. */
export const PickGrid = ({ works, onPick }: { works: WorkCard[]; onPick: (w: WorkCard) => void }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{works.map((w) => <View key={w.id} style={{ width: '33.33%', padding: 4 }}><Pressable accessibilityRole="button" accessibilityLabel={`Add ${w.title} by ${w.owner.displayName}`} onPress={() => onPick(w)} style={({ pressed }) => ({ aspectRatio: 1, borderRadius: 8, overflow: 'hidden', opacity: pressed ? 0.6 : 1 })}><Cover work={w} mini /></Pressable></View>)}</View>
);

/** For the owner: whose names are on a work, and asking someone to add theirs. */
export function MakersSheet({ w, onClose }: { w: WorkDetail; onClose: () => void }) {
  const { act } = useAct(), nav = useNav(), { data: me } = useSession();
  const { data: c } = useQuery({ queryKey: ['connections', me?.id], queryFn: () => api.connections() });
  const there = new Set([...w.makers, ...w.asked].map((p) => p.id)), free = c?.connected.map((x) => x.person).filter((p) => !there.has(p.id)) ?? [], full = there.size >= MOST_MAKERS;
  const ask = async (p: Profile) => { if (await act(async () => { await api.askMaker(w.id, p.id); return true; }, `${p.displayName} is asked.`)) track('maker_ask', { from: 'work' }); };
  const row = (p: Profile, note: string, label: string, onPress: () => void) => (
    <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 }}><Avatar person={p} size={46} /><View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{p.displayName}</T>{!!note && <T size={15} color={C.muted}>{note}</T>}</View><Button look={note ? 'quiet' : 'soft'} label={label} accessibilityLabel={`${label}: ${p.displayName}`} onPress={onPress} /></View>);
  return (
    <Sheet title="Who made this with you?" onClose={onClose}>
      <T color={C.muted}>Their name goes beside yours, and the work shows on their page too. They’re asked first. Only you can edit or delete it.</T>
      <View>
        {w.makers.map((p) => row(p, 'Made it with you', 'Remove', () => act(() => api.removeMaker(w.id, p.id), 'Removed.')))}
        {w.asked.map((p) => row(p, 'Asked, waiting', 'Take back', () => act(() => api.removeMaker(w.id, p.id), 'Taken back.')))}
        {!full && free.map((p) => row(p, '', 'Ask', () => ask(p)))}
      </View>
      {c && !free.length && !there.size && <T>You can ask people you’re connected with. <Go onPress={() => { onClose(); nav.navigate('Meet'); }}>Meet people who fit</Go></T>}
      {full && <T color={C.muted}>A work can carry six names at most.</T>}
    </Sheet>
  );
}

/** Puts works from the theatre into a collection it curates. */
export function AddWorks({ c, onClose }: { c: CollectionDetail; onClose: () => void }) {
  const { act } = useAct(), { data: me } = useSession();
  const { data: t } = useQuery({ queryKey: ['theatre', c.theatreId, me?.id], queryFn: () => api.theatre(c.theatreId!) });
  const inside = new Set(c.works.map((w) => w.id)), left = t?.works.filter((w) => !inside.has(w.id)) ?? [];
  const add = async (w: WorkCard) => { if (await act(async () => { await api.setInCollection(c.id, w.id, true); return true; }, `Added ${w.title}.`)) track('collection_add', {}); };
  return (
    <Sheet title="Add a work" onClose={onClose}>
      {t && (left.length ? <><T color={C.muted}>From {t.name}. Tap one to add it.</T><PickGrid works={left} onPick={add} /></> : <T color={C.muted}>Everything made here is already in this collection.</T>)}
      <T color={C.muted}>You can add any other work too. Open it and tap the ribbon beside its name.</T>
      <Button wide big label="Done" onPress={onClose} />
    </Sheet>
  );
}

const dateOf = (at: string) => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
export const showDates = (s: ShowcaseCard) => s.state === 'planned' ? `Opens ${dateOf(s.opensAt)}` : !s.closesAt ? 'Open now' : s.state === 'past' ? `Closed ${dateOf(s.closesAt)}` : `Open until ${dateOf(s.closesAt)}`;

export function ShowcaseTile({ s, inside }: { s: ShowcaseCard; /** On its theatre's own page. */ inside?: boolean }) {
  const nav = useNav();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Showcase: ${s.title}. ${showDates(s)}`} onPress={() => nav.push('Showcase', { id: s.id })} style={({ pressed }) => [hang, { borderRadius: 20, overflow: 'hidden', backgroundColor: C.surface, opacity: pressed ? 0.8 : 1 }]}>
      {s.covers.length > 0 && <View style={{ height: 170, flexDirection: 'row', gap: 3 }}>{s.covers.map((u, i) => <Picture key={i} uri={u} style={{ flex: i ? 1 : 1.6, height: 170 }} />)}</View>}
      <View style={{ padding: 16, gap: 3 }}><T size={15} w={600} color={C.main}>{s.state === 'open' ? 'Showcase. ' : ''}{showDates(s)}</T><T head size={24} style={{ lineHeight: 29 }}>{s.title}</T><T color={C.muted}>{plural(s.count, 'work')} to walk through{s.theatre && !inside && `, at ${s.theatre.name}`}</T></View>
    </Pressable>
  );
}

type Hung = { work: WorkCard; label: string };
/** `chosen` starts it off, for making one out of a collection. */
export function ShowcaseForm({ theatreId, initial, chosen = [], title = '', onClose, onSaved }: { theatreId: string; initial?: ShowcaseDetail; chosen?: WorkCard[]; title?: string; onClose: () => void; onSaved: (id: string) => void }) {
  const { act } = useAct(), { data: me } = useSession(), [busy, setBusy] = useState(false);
  const { data: t } = useQuery({ queryKey: ['theatre', theatreId, me?.id], queryFn: () => api.theatre(theatreId) });
  const [f, setF] = useState({ title: initial?.title ?? title, statement: initial?.statement ?? '', first: midnight(initial ? new Date(initial.opensAt) : new Date()), last: initial ? initial.closesAt && midnight(new Date(initial.closesAt)) : midnight(new Date(), 13) });
  const [rooms, setRooms] = useState<Hung[]>(() => initial?.rooms.map(({ work, label }) => ({ work, label })) ?? chosen.slice(0, 40).map((work) => ({ work, label: '' })));
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p })), left = (t?.works ?? []).filter((w) => !rooms.some((r) => r.work.id === w.id));
  const up = (i: number) => setRooms((r) => { const n = [...r]; n.splice(i - 1, 0, ...n.splice(i, 1)); return n; });
  const save = async () => {
    const fields: ShowcaseFields = { title: f.title, statement: f.statement, opensAt: f.first.toISOString(), closesAt: f.last ? endOf(f.last).toISOString() : null, rooms: rooms.map((r) => ({ workId: r.work.id, label: r.label })) };
    setBusy(true);
    const id = await act(() => api.saveShowcase(theatreId, fields, initial?.id), initial ? 'Saved.' : 'Your showcase is ready. The artists are told.');
    setBusy(false);
    if (id) { if (!initial) track('showcase_create', { works: rooms.length }); onSaved(id); }
  };
  return (
    <Sheet title={initial ? 'Edit showcase' : 'New showcase'} onClose={onClose}>
      <Field label="Name"><Input accessibilityLabel="Name" maxLength={80} placeholder="One rain, many hands" value={f.title} onChangeText={(x) => set({ title: x })} /></Field>
      <Field label="Introduction (optional)" hint="The first thing people read as they walk in."><Input accessibilityLabel="Introduction" rows={3} maxLength={1000} value={f.statement} onChangeText={(statement) => set({ statement })} /></Field>
      <T head size={20}>{rooms.length ? 'In this order' : 'Choose the works'}</T>
      {rooms.map(({ work: w, label }, i) => (
        <View key={w.id} style={{ flexDirection: 'row', gap: 12, borderRadius: 14, backgroundColor: C.soft, padding: 10 }}>
          <View style={{ width: 72, height: 72, borderRadius: 8, overflow: 'hidden' }}><Cover work={w} mini /></View>
          <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T w={600} numberOfLines={1} style={{ flex: 1 }}>{i + 1}. {w.title}</T><IconButton label={`Move ${w.title} up`} icon={ArrowUp} disabled={!i} onPress={() => up(i)} /><IconButton label={`Take out ${w.title}`} icon={X} onPress={() => setRooms((r) => r.filter((x) => x.work.id !== w.id))} /></View>
            <Input accessibilityLabel={`Words beside ${w.title}`} multiline maxLength={300} placeholder="Words beside it (optional)" value={label} onChangeText={(x) => setRooms((r) => r.map((y, n) => (n === i ? { ...y, label: x } : y)))} /></View>
        </View>))}
      {left.length > 0 && <><T color={C.muted}>{rooms.length ? 'Tap to add more' : 'Tap them in the order people should see them'}</T><PickGrid works={left} onPick={(work) => setRooms((r) => [...r, { work, label: '' }])} /></>}
      <Day label="First day" value={f.first} onChange={(first) => set({ first, last: f.last && f.last < first ? first : f.last })} />
      {f.last ? <><Day label="Last day" value={f.last} onChange={(last) => set({ last: last < f.first ? f.first : last })} /><Button look="bare" label="Keep it open with no last day" onPress={() => set({ last: null })} /></> : <Button look="quiet" wide label="Choose a last day" onPress={() => set({ last: midnight(f.first, 13) })} />}
      <Button wide big busy={busy} disabled={!rooms.length || !f.title.trim()} label={initial ? 'Save changes' : f.first > new Date() ? 'Save. It opens by itself' : 'Open the showcase'} onPress={save} />
    </Sheet>
  );
}
