import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Pressable, View } from 'react-native';
import { Camera, Image as ImageIcon, Images, Music, PenLine, SlidersHorizontal } from 'lucide-react-native';
import { KalaError, type ChallengeDetail, type Discipline, type MediaKind, type Profile, type WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, messageOf, timing, useAct, useScreenQuery, useSession } from '../lib/app';
import { choose, type Prepared, type Source } from '../lib/media';
import { samplePiece } from '../lib/backend';
import { follow, Upload } from '../lib/sending';
import { reportError } from '../lib/usage';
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
  return <Page>{p.challenge ? <Enter id={p.challenge} /> : p.interpret ? <Interpret id={p.interpret} /> : <><Title tip="A picture, a sound, a video or a few lines. Images can be up to 15 MB, audio up to 20 MB, and video up to 60 seconds.">{p.first ? 'Add your first piece' : 'Add your piece'}</Title><Form theatreId={p.theatre} placeId={p.place} first={p.first} friend={p.with} /></>}</Page>;
};
function Enter({ id }: { id: string }) {
  const { data: me } = useSession(), nav = useNav(), q = useScreenQuery({ queryKey: ['challenge', id, me?.id], queryFn: () => api.challenge(id) });
  return <Load q={q}>{(c) => !c.canEnter && c.theatre ? <Empty title={`This one is for members of ${c.theatre.name}`} action={<Button look="quiet" label="See the theatre" onPress={() => nav.push('Theatre', { id: c.theatre!.id })} />} />
    : c.state !== 'open' ? <Empty title="This challenge isn’t open" action={<Button look="quiet" label="See all challenges" onPress={() => nav.navigate('Challenges')} />} />
      : <><Title sub={c.brief}>{c.title}</Title><T color={C.muted} style={{ marginBottom: 20 }}>{timing(c)}.{c.disciplines.length > 0 && ` For ${c.disciplines.join(', ').toLowerCase()}.`}</T><Form challenge={c} /></>}</Load>;
}
function Interpret({ id }: { id: string }) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['work', id, me?.id], queryFn: () => api.work(id) });
  return <Load q={q}>{(w) => w.ownerId === me?.id ? <Empty title="This one is yours" tip="Answers are for other people’s work." /> : <>
    <Title tip="Make something of your own that answers it, in any form you like. Even a few lines count.">{`Answer “${w.title}”`}</Title>
    <View style={{ marginBottom: 24 }}><WorkLink work={w} under={`${w.owner.displayName} is credited and told`} /></View>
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

const SOURCES = [['library', 'Photo or video', Images, 'red', 'quarter'], ['camera', 'Take a photo', Camera, 'plum', 'ring'], ['audio', 'Audio file', Music, 'blue', 'corner']] as const;
/** How long someone waits on this page before the rest goes on without them, in milliseconds. */
const PATIENCE = 900;
/** An answer to a members-only work starts out in the same theatre. */
function Form({ challenge, original, theatreId, placeId, first, friend }: { placeId?: string; first?: boolean; /** Starts chosen, by username. */ friend?: string; challenge?: ChallengeDetail; original?: WorkDetail; theatreId?: string }) {
  const only = challenge?.disciplines.length ? challenge.disciplines : undefined;
  const blank: WorkDraft = { title: '', description: '', discipline: only?.length === 1 ? only[0]! : '', tags: '', noAiTraining: true, body: '', meaning: '', wantsFeedback: false, ai: 'none' };
  const [draft, setDraft] = useState(blank), set = (p: Partial<WorkDraft>) => setDraft((d) => ({ ...d, ...p }));
  const [media, setMedia] = useState<Prepared | null>(null), [written, setWritten] = useState(false);
  const [part, setPart] = useState(0), [more, setMore] = useState(!!friend), [busy, setBusy] = useState<'file' | 'publish' | null>(null), [error, setError] = useState('');
  const [place, setWhere] = useState(theatreId), [membersOnly, setMembersOnly] = useState(!!original?.membersOnly);
  const { say } = useAct(), client = useQueryClient(), nav = useNav(), { data: me } = useSession();
  const { data: all } = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const mine = all?.filter((t) => t.role) ?? [], where = place ?? (original ? '' : (mine.find((t) => !t.partOf && t.visibility === 'public')?.id ?? '')), theatre = mine.find((t) => t.id === where); // Your own theatre first, so that posting once is enough.
  // A challenge's entries belong to the challenge's theatre.
  const [madeAt, setMadeAt] = useState<string | null>(placeId ?? null), stage = challenge ? challenge.theatreId ?? undefined : theatre?.id, { data: places } = usePlaces(stage), spot = places?.find((x) => x.id === madeAt);
  // Always in sight, because it can't be taken back once people have looked.
  const shut = challenge ? all?.find((t) => t.id === challenge.theatreId)?.visibility === 'members' : theatre && (membersOnly || theatre.visibility === 'members'), seen = shut ? `Only members of ${challenge?.theatre?.name ?? theatre?.name} will see it` : 'Everyone can see it';
  const [withIds, setWithIds] = useState<string[] | null>(null), { data: known } = useScreenQuery({ queryKey: ['connections', me?.id], queryFn: () => api.connections() });
  const friends = known?.connected.map((c) => c.person) ?? [], chosen = withIds ?? friends.filter((p) => p.username === friend).map((p) => p.id);
  // It goes up while they write, and is taken back when they choose something else or leave.
  const up = useRef<Upload | null>(null), kept = useRef(false), left = useRef(false);
  useEffect(() => () => { left.current = true; if (!kept.current) up.current?.drop(); }, []);
  const take = (p: Prepared) => { up.current?.drop(); up.current = new Upload(p); setMedia(p); set({ discipline: guess(p.kind, me, only) }); };
  const pick = async (from: Source) => {
    setBusy('file'); setError('');
    try { const p = await choose(from, setPart); if (p) take(p); } catch (e) { setError(messageOf(e)); }
    setBusy(null); setPart(0);
  };
  const write = (on: boolean) => { setWritten(on); setError(''); if (on) set({ discipline: guess('text', me, only) }); };
  const publish = async () => {
    if (!written && !media) return setError('Choose a file first.');
    if (written && !draft.body.trim()) return setError('Write something first.');
    setError('');
    const { width, height, seconds, kind } = written || !media ? { width: 800, height: 800, seconds: undefined, kind: 'text' } : media, upload = written ? null : up.current;
    const fields = toFields({ ...draft, title: named(draft, written) }, written);
    const run = async () => api.createWork({ ...fields, ownershipConfirmed: true, challengeId: challenge?.id, interpretsId: original?.id, theatreId: challenge ? null : theatre?.id, membersOnly: !!theatre && membersOnly, withIds: chosen, ...(spot ? { placeId: spot.id } : {}), file: null, thumb: null, sent: await upload?.ready(), width, height, seconds });
    const done = (id: string, late?: boolean) => {
      upload?.shared();
      client.invalidateQueries(); // Nobody waits for this: the pages fill in by themselves.
      const words = challenge ? 'You’re in. Now see what everyone else made.' : original ? `Your answer is up. ${original.owner.displayName} is told.` : late ? 'Your piece is up.' : '';
      if (words) say(words);
      track('work_upload', { media_kind: kind, discipline: fields.discipline, tags_count: fields.tags.length });
      if (chosen.length) track('maker_ask', { from: 'upload' });
      if (challenge) track('challenge_enter', { media_kind: kind });
      if (original) track('interpretation_create', { media_kind: kind });
      return id;
    };
    const wrong = (e: unknown) => { if (!(e instanceof KalaError)) { console.warn(e); reportError(e); } return messageOf(e); };
    setBusy('publish'); kept.current = true;
    const going = run(), quick = await Promise.race([going.catch((e) => ({ problem: wrong(e) })), new Promise<null>((ok) => { setTimeout(ok, PATIENCE, null); })]);
    setBusy(null);
    if (quick && typeof quick === 'object') { kept.current = false; if (left.current) upload?.drop(); return setError(quick.problem); } // The form stays filled, so trying again is one tap.
    const id = quick ? done(quick) : null;
    if (!id) follow({ title: fields.title, uri: media?.kind === 'image' ? media.uri : undefined, going, run, done: (x) => { done(x, true); }, drop: () => upload?.drop(), messageOf: wrong }); // It finishes while they go on.
    if (challenge) nav.popTo('Challenge', { id: challenge.id });
    else if (original) { if (id) nav.replace('Work', { id }); else nav.popTo('Work', { id: original.id }); }
    else { setArt(null); nav.popTo('Start', { ...(id ? { fresh: id } : {}), theatre: 'all' }); } // On the whole canvas, so that the new piece is there.
  };
  return (
    <View style={{ gap: 16 }}>
      {!written && !media ? <View style={{ gap: 12 }}>
        {busy === 'file' ? <Button busy look="soft" wide label={part ? `Making your video smaller, ${Math.round(part * 100)}%` : 'Getting it ready'} /> : <><Tiles>{SOURCES.map(([from, label, icon, hue, cut]) => <Tile2 key={from} full label={label} icon={icon} hue={hue} cut={cut} onPress={() => pick(from)} />)}<Tile2 full label="Write something" icon={PenLine} hue="teal" cut="eye" onPress={() => write(true)} /></Tiles>{samplePiece && <Way label="Use a sample photo" sub="Only in this preview" icon={ImageIcon} back={C.edge} onPress={() => take(samplePiece!())} />}</>}
        {first && <Button look="bare" wide label="Look around first" onPress={() => nav.popTo('Start')} />}
        {!!error && <T accessibilityRole="alert" color={C.danger}>{error}</T>}
      </View> : <>
      {written ? <WordsInput draft={draft} set={set} /> : media && <>
        {media.kind === 'image' && <Picture uri={media.uri} label="Preview of your work" fit="contain" style={{ width: '100%', height: 240 }} />}
        {media.kind === 'video' && <Video key={media.uri} uri={media.uri} poster={null} width={media.width} height={media.height} title="your video" />}
        {media.kind === 'audio' && <><T w={600} numberOfLines={1}>{media.name}</T><Sound key={media.uri} uri={media.uri} title="your audio" /></>}
      </>}
      <Button look="bare" wide label="Choose something else" onPress={() => { up.current?.drop(); up.current = null; setMedia(null); write(false); }} style={{ marginVertical: -14 }} />
      <FirstInputs draft={draft} set={set} />
      {more ? <>
      {challenge ? challenge.theatre && <T color={C.muted}>Shown in {challenge.theatre.name}, to {all?.find((t) => t.id === challenge.theatreId)?.visibility === 'members' ? 'its members only' : 'everyone'}.</T> : mine.length > 0 && <View>
        <Field label="Where should it be shown?" hint={seen} tip="It also shows on your own page, to the same people."><Select label="Where should it be shown?" value={theatre?.id ?? ''} options={[['', 'All of KALA'], ...mine.map((t) => [t.id, t.name] as const)]} onChange={(v) => { setWhere(v); setMembersOnly(false); }} /></Field>
        {theatre?.visibility === 'public' && <Check on={membersOnly} onChange={setMembersOnly}>{`Only members of ${theatre.name} can see this`}</Check>}
      </View>}
      {stage && <PlaceInput theatreId={stage} value={spot?.id ?? null} onChange={setMadeAt} />}
      {friends.length > 0 && <Field label="Who made it with you?" tip="They’re asked first. When they say yes, it carries both names and shows on both pages."><Chips>{friends.map((p) => { const on = chosen.includes(p.id); return <Chip key={p.id} label={p.displayName} on={on} onPress={() => { if (on || chosen.length < 5) setWithIds(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id]); }} />; })}</Chips></Field>}
      <MoreInputs draft={draft} set={set} only={only} />
      </> : <Pressable accessibilityRole="button" onPress={() => setMore(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, backgroundColor: C.surface, padding: 16 }}><SlidersHorizontal size={22} color={C.main} /><View style={{ flex: 1 }}><T w={600}>{challenge ? challenge.title : theatre?.name ?? 'All of KALA'}, {draft.discipline.toLowerCase()}{spot && `, ${spot.name}`}</T><T size={13} color={C.main}>{seen}</T></View></Pressable>}
      {!!error && <T accessibilityRole="alert" color={C.danger}>{error}</T>}
      <View style={{ gap: 10 }}><Button big wide busy={busy === 'publish'} disabled={busy === 'file'} label="Share" onPress={publish} /><T center size={13} color={C.muted}>By sharing, you confirm that you made this or have the right to share it.</T></View>
      </>}
    </View>
  );
}
