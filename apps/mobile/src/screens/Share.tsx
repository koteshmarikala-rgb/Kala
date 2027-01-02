import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Camera, Image as ImageIcon, Images, Music, PenLine, SlidersHorizontal } from 'lucide-react-native';
import type { ChallengeDetail, Discipline, MediaKind, Profile, WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, messageOf, timing, useAct, useScreenQuery, useSession } from '../lib/app';
import { choose, type Prepared, type Source } from '../lib/media';
import { samplePiece } from '../lib/backend';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { WorkLink } from '../components/cards';
import { setArt } from '../components/arts';
import { FirstInputs, MoreInputs, toFields, WordsInput, type WorkDraft } from '../components/dialogs';
import { PlaceInput, usePlaces } from '../components/places';
import { Sound, Video } from '../components/players';
import { T } from '../components/text';
import { Button, Check, Chip, Chips, Empty, Field, Load, Page, Picture, Select, Tile2, Tiles, Title, Way } from '../components/ui';

/** Adding a piece, also in answer to a challenge or a work. */
export const Share = ({ route }: Partial<Props<'Share'>>) => {
  const p = route?.params ?? {};
  return <Page>{p.challenge ? <Enter id={p.challenge} /> : p.interpret ? <Interpret id={p.interpret} /> : <><Title sub={p.first ? 'It takes a minute, and it joins today’s canvas.' : undefined}>{p.first ? 'Add your first piece' : 'Add your piece'}</Title><Form theatreId={p.theatre} placeId={p.place} first={p.first} friend={p.with} /></>}</Page>;
};
function Enter({ id }: { id: string }) {
  const { data: me } = useSession(), nav = useNav(), q = useScreenQuery({ queryKey: ['challenge', id, me?.id], queryFn: () => api.challenge(id) });
  return <Load q={q}>{(c) => !c.canEnter && c.theatre ? <Empty title={`This one is for members of ${c.theatre.name}`} action={<Button look="quiet" label="See the theatre" onPress={() => nav.push('Theatre', { id: c.theatre!.id })} />} />
    : c.state !== 'open' ? <Empty title="This challenge isn’t open" action={<Button look="quiet" label="See all challenges" onPress={() => nav.navigate('Challenges')} />} />
      : <><Title sub={c.brief}>{c.title}</Title><T color={C.muted} style={{ marginBottom: 20 }}>{timing(c)}.{c.disciplines.length > 0 && ` For ${c.disciplines.join(', ').toLowerCase()}.`}</T><Form challenge={c} /></>}</Load>;
}
function Interpret({ id }: { id: string }) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['work', id, me?.id], queryFn: () => api.work(id) });
  return <Load q={q}>{(w) => w.ownerId === me?.id ? <Empty title="This one is yours">Answers are for other people’s work.</Empty> : <>
    <Title sub="Make something of your own that answers it, in any form you like. Even a few lines count.">{`Answer “${w.title}”`}</Title>
    <View style={{ marginBottom: 24 }}><WorkLink work={w} under={`${w.owner.displayName} is credited on your work, and told about it.`} /></View>
    <Form original={w} theatreId={w.membersOnly ? w.theatreId ?? undefined : undefined} />
  </>}</Load>;
}

/** A good first guess at the art form, from the file and what the member makes. It can be changed. */
const USUAL: Record<MediaKind, Discipline> = { image: 'Photography', video: 'Film and animation', audio: 'Music', text: 'Literature and poetry' }, SEEN: Discipline[] = ['Painting and drawing', 'Photography', 'Dance', 'Sculpture', 'Digital art', 'Illustration', 'Craft and design'];
function guess(kind: MediaKind, me: Profile | null | undefined, only?: Discipline[]): Discipline {
  const fits = kind === 'image' ? SEEN : kind === 'video' ? [...SEEN, 'Film and animation' as const, 'Music' as const] : [USUAL[kind]];
  const one = [...(me?.disciplines ?? []).filter((d) => fits.includes(d)), USUAL[kind]];
  return only ? one.find((d) => only.includes(d)) ?? only[0]! : one[0]!;
}
/** A title for a piece without one: a poem's first line, or nothing more than that it has none. */
const named = (d: WorkDraft, written: boolean) => d.title.trim() || (written ? d.body.trim().split('\n')[0]!.slice(0, 60) : '') || 'Untitled';

const SOURCES = [['library', 'Photo or video', Images, '#bf3420'], ['camera', 'Take a photo', Camera, '#5b3a86'], ['audio', 'Audio file', Music, '#2c4a8a']] as const;
/** An answer to a members-only work starts out in the same theatre. */
function Form({ challenge, original, theatreId, placeId, first, friend }: { placeId?: string; first?: boolean; /** Starts chosen, by username. */ friend?: string; challenge?: ChallengeDetail; original?: WorkDetail; theatreId?: string }) {
  const only = challenge?.disciplines.length ? challenge.disciplines : undefined;
  const blank: WorkDraft = { title: '', description: '', discipline: only?.length === 1 ? only[0]! : '', tags: '', noAiTraining: true, body: '', meaning: '', wantsFeedback: false, ai: 'none' };
  const [draft, setDraft] = useState(blank), set = (p: Partial<WorkDraft>) => setDraft((d) => ({ ...d, ...p }));
  const [media, setMedia] = useState<Prepared | null>(null), [written, setWritten] = useState(false);
  const [part, setPart] = useState(0), [more, setMore] = useState(!!friend), [busy, setBusy] = useState<'file' | 'publish' | null>(null), [error, setError] = useState('');
  const [place, setWhere] = useState(theatreId), [membersOnly, setMembersOnly] = useState(!!original?.membersOnly);
  const { act } = useAct(), nav = useNav(), { data: me } = useSession();
  const { data: all } = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const mine = all?.filter((t) => t.role) ?? [], where = place ?? (original ? '' : (mine.find((t) => !t.partOf && t.visibility === 'public')?.id ?? '')), theatre = mine.find((t) => t.id === where); // Your own theatre first, so that posting once is enough.
  // A challenge's entries belong to the challenge's theatre.
  const [madeAt, setMadeAt] = useState<string | null>(placeId ?? null), stage = challenge ? challenge.theatreId ?? undefined : theatre?.id, { data: places } = usePlaces(stage), spot = places?.find((x) => x.id === madeAt);
  const [withIds, setWithIds] = useState<string[] | null>(null), { data: known } = useScreenQuery({ queryKey: ['connections', me?.id], queryFn: () => api.connections() });
  const friends = known?.connected.map((c) => c.person) ?? [], chosen = withIds ?? friends.filter((p) => p.username === friend).map((p) => p.id);
  const take = (p: Prepared) => { setMedia(p); set({ discipline: guess(p.kind, me, only) }); };
  const pick = async (from: Source) => {
    setBusy('file'); setError('');
    try { const p = await choose(from, setPart); if (p) take(p); } catch (e) { setError(messageOf(e)); }
    setBusy(null); setPart(0);
  };
  const write = (on: boolean) => { setWritten(on); setError(''); if (on) set({ discipline: guess('text', me, only) }); };
  // Said before sharing, because a theatre for members only keeps a work from everyone else.
  const inside = challenge?.theatre ? all?.find((t) => t.id === challenge.theatreId)?.visibility === 'members' && challenge.theatre.name : theatre && (theatre.visibility === 'members' || membersOnly) && theatre.name, seen = inside ? `Only members of ${inside} will see it` : 'Everyone on KALA can see it';
  const publish = async () => {
    if (!written && !media) return setError('Choose a file first.');
    if (written && !draft.body.trim()) return setError('Write something first.');
    setError('');
    const { file, thumb, width, height, seconds, kind } = written || !media ? { file: null, thumb: null, width: 800, height: 800, seconds: undefined, kind: 'text' } : media;
    const fields = toFields({ ...draft, title: named(draft, written) }, written);
    setBusy('publish');
    const id = await act(() => api.createWork({ ...fields, ownershipConfirmed: true, challengeId: challenge?.id, interpretsId: original?.id, theatreId: challenge ? null : theatre?.id, membersOnly: !!theatre && membersOnly, withIds: chosen, ...(spot ? { placeId: spot.id } : {}), file, thumb, width, height, seconds }),
      challenge ? 'You’re in. Now see what everyone else made.' : original ? `Your answer is up. ${original.owner.displayName} is told.` : undefined);
    setBusy(null);
    if (!id) return; // The form stays filled, so trying again is one tap.
    track('work_upload', { media_kind: kind, discipline: fields.discipline, tags_count: fields.tags.length });
    if (chosen.length) track('maker_ask', { from: 'upload' });
    if (challenge) track('challenge_enter', { media_kind: kind });
    if (original) track('interpretation_create', { media_kind: kind });
    if (challenge) nav.popTo('Challenge', { id: challenge.id });
    else if (original) nav.replace('Work', { id });
    else { setArt(null); nav.popTo('Start', { fresh: id, theatre: theatre?.id ?? 'all' }); } // On the whole canvas, so that the new piece is there.
  };
  return (
    <View style={{ gap: 16 }}>
      {!written && !media ? <View style={{ gap: 12 }}>
        {busy === 'file' ? <Button busy look="soft" wide label={part ? `Making your video smaller, ${Math.round(part * 100)}%` : 'Getting it ready'} /> : <><Tiles>{SOURCES.map(([from, label, icon, back]) => <Tile2 key={from} full label={label} icon={icon} tint={back} onPress={() => pick(from)} />)}<Tile2 full label="Write something" icon={PenLine} tint="#08716c" onPress={() => write(true)} /></Tiles>{samplePiece && <Way label="Use a sample photo" sub="Only in this preview" icon={ImageIcon} back={C.edge} onPress={() => take(samplePiece!())} />}</>}
        <T size={14} color={C.muted}>Images up to 15 MB, audio up to 20 MB, video up to 60 seconds</T>
        {first && <Button look="bare" wide label="Look around first" onPress={() => nav.popTo('Start')} />}
        {!!error && <T accessibilityRole="alert" color={C.danger}>{error}</T>}
      </View> : <>
      {written ? <WordsInput draft={draft} set={set} /> : media && <>
        {media.kind === 'image' && <Picture uri={media.uri} label="Preview of your work" fit="contain" style={{ width: '100%', height: 240 }} />}
        {media.kind === 'video' && <Video key={media.uri} uri={media.uri} poster={null} width={media.width} height={media.height} title="your video" />}
        {media.kind === 'audio' && <><T w={600} numberOfLines={1}>{media.name}</T><Sound key={media.uri} uri={media.uri} title="your audio" /></>}
      </>}
      <Button look="bare" wide label="Choose something else" onPress={() => { setMedia(null); write(false); }} style={{ marginVertical: -14 }} />
      <FirstInputs draft={draft} set={set} />
      {more ? <>
      {challenge ? challenge.theatre && <T color={C.muted}>Shown in {challenge.theatre.name}, to {all?.find((t) => t.id === challenge.theatreId)?.visibility === 'members' ? 'its members only' : 'everyone'}.</T> : mine.length > 0 && <View>
        <Field label="Where should it be shown?" hint={theatre?.visibility === 'members' ? 'Only members of this theatre will see it.' : theatre ? 'It joins this theatre’s canvas, your own page and KALA.' : 'It joins the canvas, and your own page.'}><Select label="Where should it be shown?" value={theatre?.id ?? ''} options={[['', 'All of KALA'], ...mine.map((t) => [t.id, t.name] as const)]} onChange={(v) => { setWhere(v); setMembersOnly(false); }} /></Field>
        {theatre?.visibility === 'public' && <Check on={membersOnly} onChange={setMembersOnly}>{`Only members of ${theatre.name} can see this`}</Check>}
      </View>}
      {stage && <PlaceInput theatreId={stage} value={spot?.id ?? null} onChange={setMadeAt} />}
      {friends.length > 0 && <Field label="Who made it with you?" hint="They’re asked first. When they say yes, it carries both names and shows on both pages."><Chips>{friends.map((p) => { const on = chosen.includes(p.id); return <Chip key={p.id} label={p.displayName} on={on} onPress={() => { if (on || chosen.length < 5) setWithIds(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id]); }} />; })}</Chips></Field>}
      <MoreInputs draft={draft} set={set} only={only} />
      </> : <Pressable accessibilityRole="button" onPress={() => setMore(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, backgroundColor: C.surface, padding: 16 }}><SlidersHorizontal size={22} color={C.main} /><View style={{ flex: 1 }}><T w={600}>{challenge ? challenge.title : theatre?.name ?? 'All of KALA'}, {draft.discipline.toLowerCase()}{spot && `, ${spot.name}`}</T><T size={15} color={C.main}>{seen}</T><T size={15} color={C.muted}>{spot ? 'Change this, or add who made it with you' : places ? 'Change this, or add where and with whom you made it' : 'Change this, or add who made it with you'}</T></View></Pressable>}
      {!!error && <T accessibilityRole="alert" color={C.danger}>{error}</T>}
      <View style={{ gap: 10 }}><Button big wide busy={busy === 'publish'} disabled={busy === 'file'} label="Share" onPress={publish} /><T center size={14} color={C.muted}>By sharing, you confirm that you made this or have the right to share it.</T></View>
      </>}
    </View>
  );
}
