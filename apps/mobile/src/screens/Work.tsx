import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Animated, Pressable, View, useWindowDimensions, type GestureResponderHandlers } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bookmark, Brush, ChevronDown, ChevronLeft, ChevronRight, Ellipsis, Flag, Lock, Pencil, Pin, Send, Trash2, UserMinus, Users, UsersRound } from 'lucide-react-native';
import { AI_LABELS, MOODS, type CommentView, type Discipline, type WorkCard, type WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { firstName } from '@kala/business-logic';
import { ago, api, plural, useAct, useGate, useScreenQuery, useSession, useShare } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { Arts, setArt, useArt } from '../components/arts';
import { CollectionList, Picked, Rail, VoteButton, Wall, WorkLink, WorkTile } from '../components/cards';
import { CollectSheet, ReportSheet, toFields, WordsInput, WorkInputs, type WorkDraft } from '../components/dialogs';
import { Dial } from '../components/dial';
import { useSlide } from '../components/slide';
import { BAR, Bar, Beam, Shown } from '../components/shown';
import { Glow } from '../components/light';
import { Go, Heading, T } from '../components/text';
import { PlaceInput } from '../components/places';
import { MakersSheet, Names } from '../components/together';
import { Avatar, Button, Check, Confirm, IconButton, Input, Load, Menu, Notice, Page, Row, Section, Sheet, type Icon } from '../components/ui';
import { Answers, Feel, Quiet } from '../components/views';

/** On the dial, works that nobody has put a feeling to yet. */
const UNFELT = 'New';
type Sheets = 'collect' | 'report' | 'edit' | 'delete' | 'menu' | 'makers' | null;
interface Beside { hand: GestureResponderHandlers; go: (by: number) => void; before: boolean; after: boolean }
/** One work, alone in the light. A slide shows the one before or after it, and the dial underneath finds another. */
export function Work({ route: { params }, navigation }: Props<'Work'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['work', params.id, me?.id], queryFn: () => api.work(params.id) }), w = q.data;
  const { data: others } = useScreenQuery({ queryKey: ['d-works', me?.id, {}], queryFn: () => api.discoverWorks({}) });
  const art = useArt(), all = w ? [...new Map([w as WorkCard, ...(others ?? [])].map((x) => [x.id, x])).values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : [];
  // By mood once people have felt something, and by art form until then.
  const moods = all.some((x) => x.mood), kind = (x: WorkCard) => (moods ? (x.mood ? MOODS[x.mood] : UNFELT) : x.discipline as string);
  // The dial turns through one art form when one is chosen. The work on show always counts, wherever it was opened from.
  const within = moods && art ? all.filter((x) => x.discipline === art || x.id === w!.id) : all;
  const words = [...new Set(within.map(kind))].sort((a, b) => Number(a === UNFELT) - Number(b === UNFELT) || a.localeCompare(b)), now = w ? kind(w) : '';
  const show = (x?: WorkCard) => { if (x && x.id !== w!.id) navigation.setParams({ id: x.id, collect: undefined, comment: undefined }); };
  // Sliding stays with one artist, newest first: from your own work only to yours, and from someone else's only to theirs. The artist is kept while the next work loads.
  const [by, setBy] = useState<{ id: string; username: string } | null>(null);
  if (w && by?.id !== w.ownerId) setBy({ id: w.ownerId, username: w.owner.username });
  const { data: theirs } = useScreenQuery({ queryKey: ['profile', by?.username, me?.id], queryFn: () => api.profile(by!.username), enabled: !!by });
  const line = (theirs?.works ?? []).filter((x) => x.ownerId === by?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((x) => x.id), spot = line.indexOf(params.id), before = spot > 0 ? line[spot - 1] : undefined, after = spot < 0 ? undefined : line[spot + 1];
  const { x, hand, go } = useSlide(params.id, before, after, (id) => navigation.setParams({ id, collect: undefined, comment: undefined }));
  const store = useQueryClient(), shown = !!w;
  // The ones beside it are fetched once this one is up, so that a slide doesn't wait.
  useEffect(() => { if (shown) for (const id of [after, before]) if (id) store.prefetchQuery({ queryKey: ['work', id, me?.id], queryFn: () => api.work(id) }); }, [shown, before, after, me?.id, store]);
  const turn = (word: string) => {
    const same = within.filter((x) => kind(x) === word), next = same[(same.findIndex((x) => x.id === w!.id) + 1) % same.length];
    show(next);
  };
  // The same mood in the new art form if there is one, and its newest work if not.
  const choose = (d: Discipline | null) => { setArt(d); if (d && w!.discipline !== d) { const some = all.filter((x) => x.discipline === d); show(some.find((x) => kind(x) === now) ?? some[0]); } };
  // The dial waits until this work has had its moment.
  // The question follows a first feeling, and those who come back later go straight to the meaning.
  const [asking, setAsking] = useState(''), said = !!w && (!!w.myView || (!!w.feeling && asking !== w.id)), unfelt = w && !w.feeling ? w.id : '';
  useEffect(() => { if (unfelt) setAsking(unfelt); }, [unfelt]);
  const gate = useGate(), share = useShare(), ours = !!w && (w.ownerId === me?.id || w.isMaker), full = said || ours;
  const [open, setOpen] = useState<Sheets>(params.collect ? 'collect' : null), [was, setWas] = useState(params.id);
  if (was !== params.id) { setWas(params.id); setOpen(null); }
  // Under the lights until the viewer has answered. Then it's at the end of the page, so that it never covers what was said.
  const dial = w && !ours && !(asking === w.id && w.feeling && !w.myView) && !w.askedToMake && <>{moods && <Arts has={all.map((x) => x.discipline)} onChoose={choose} style={{ alignSelf: 'center', marginVertical: 8 }} />}{words.length > 1 && <Dial moods={moods} words={words} now={now} onTurn={turn} />}</>;
  return (
    <View style={{ flex: 1, backgroundColor: C.canvas }}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: x }] }}><Page key={params.id} bare><Load q={q}>{(x) => <Detail w={x} beside={{ hand, go, before: !!before, after: !!after }} after={said ? dial : null} said={said} asking={asking === x.id} onAsk={(on) => setAsking(on ? x.id : '')} open={open} setOpen={setOpen} comment={params.comment} />}</Load></Page></Animated.View>
      <Bar>{w && <>{full && w.ownerId !== me?.id && <IconButton label={w.collected ? 'Kept in a collection' : 'Keep in a collection'} icon={Bookmark} color={w.collected ? C.main : C.ink} fill={w.collected ? C.main : undefined} onPress={() => gate(() => setOpen('collect'))} />}{full && !w.hidden && <IconButton label="Share" icon={Send} onPress={() => share('work', `/w/${w.id}`, w.title)} />}<IconButton label="Share, keep and more" icon={Ellipsis} onPress={() => setOpen('menu')} /></>}</Bar>
      {!said && dial}
    </View>
  );
}

/** Keeps its place at either end of the list, so that the title doesn't move. */
const Step = ({ label, icon, on, onPress }: { label: string; icon: Icon; on: boolean; onPress: () => void }) => (on ? <IconButton label={label} icon={icon} onPress={onPress} /> : <View style={{ width: 44 }} />);
function Detail({ w, beside, after, said, asking, onAsk, open, setOpen, comment }: { w: WorkDetail; beside: Beside; after?: ReactNode; /** The viewer has responded, so everything else may show. */ said: boolean; asking: boolean; onAsk: (on: boolean) => void; open: Sheets; setOpen: (s: Sheets) => void; comment?: boolean }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), nav = useNav(), share = useShare(), inset = useSafeAreaInsets(), { width, height } = useWindowDimensions();
  const [more, setMore] = useState(!!comment), close = () => setOpen(null), mine = w.ownerId === me?.id, ours = mine || w.isMaker, name = firstName(w.owner);
  const { data: pins } = useScreenQuery({ queryKey: ['spotlight', me?.id], queryFn: () => api.mySpotlight(), enabled: !!me?.onboarded }), pinned = !!pins?.includes(w.id);
  const { data: challenge } = useScreenQuery({ queryKey: ['challenge', w.challenge?.id, me?.id], queryFn: () => api.challenge(w.challenge!.id), enabled: !!w.challenge && !mine });
  // The picture steps back once there are words to write or read.
  const words = !!w.myView?.replies.length || (ours && w.viewCount > 0), tall = height * (words ? 0.24 : asking && w.feeling && !w.myView ? 0.29 : said || ours ? 0.38 : 0.46);
  return (
    <>
      {w.thumbUrl && <Glow key={w.id} uri={w.thumbUrl} style={{ position: 'absolute', left: 0, right: 0, top: inset.top + BAR + Math.min(tall, width / (w.width / w.height || 1)) - 30, height: 380 }} />}
      {w.mediaKind === 'text' && <Beam wide={width} />}
      <View style={{ paddingHorizontal: 16, paddingTop: inset.top + BAR, paddingBottom: inset.bottom + 30, gap: 16 }}>
        {w.hidden && <Notice>Moderators have hidden this work. Only its artist and KALA moderators can see it.</Notice>}
        <View {...beside.hand} style={{ marginHorizontal: -16 }}><Shown w={w} url={w.mediaUrl} wide={width} tall={tall} onPlay={() => track('video_play', { discipline: w.discipline })} /></View>
        <View {...beside.hand} style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: -8, marginTop: w.mediaKind === 'image' ? -14 : 0 }}>{(beside.before || beside.after) && <Step label="Previous work" icon={ChevronLeft} on={beside.before} onPress={() => beside.go(-1)} />}<View style={{ flex: 1, gap: 2 }}><Heading center size={27} style={{ lineHeight: 33 }}>{w.title.replace(/ (\S{1,12})$/, '\u00a0$1')}</Heading><T center size={15} color={C.muted} style={{ lineHeight: 22 }}>by <Names w={w} me={me?.id} size={15} />, {ago(w.createdAt).replaceAll(' ', '\u00a0')}</T>{w.ai && w.ai !== 'none' && <T center size={15} w={600}>{AI_LABELS[w.ai]}</T>}</View>{(beside.before || beside.after) && <Step label="Next work" icon={ChevronRight} on={beside.after} onPress={() => beside.go(1)} />}</View>
        {w.askedToMake && <View style={{ borderRadius: 20, backgroundColor: C.main, padding: 18, gap: 10 }}><T head size={18} color={C.night} style={{ lineHeight: 23 }}>Did you make this with {name}?</T><T color={C.night}>Your name goes beside theirs, and it shows on your page too.</T>
          <View style={{ flexDirection: 'row', gap: 10 }}><Button big look="white" label="Yes, add my name" onPress={() => act(() => api.answerMaker(w.id, true), 'Your name is on it.')} style={{ flex: 1 }} /><Button big look="bare" color={C.night} label="No" onPress={() => act(() => api.answerMaker(w.id, false), 'Declined. They aren’t told.')} /></View></View>}
        {w.asked.length > 0 && <T accessibilityRole="button" color={C.muted} onPress={() => setOpen('makers')} style={{ marginTop: -8, paddingVertical: 6, textDecorationLine: 'underline' }}>Waiting for {w.asked.map((p) => p.displayName).join(', ')} to say yes</T>}
        {ours ? <><Answers w={w} /><Meaning w={w} name={mine ? undefined : name} onEdit={() => setOpen('edit')} /></> : !w.askedToMake && <Feel w={w} asking={asking} onAsk={onAsk} />}
        {said && challenge?.voting && challenge.canEnter && !w.isMaker && <View style={{ borderRadius: 14, backgroundColor: C.soft, padding: 14, gap: 10 }}><T>{challenge.myVote === w.id ? 'This has your vote in the challenge.' : 'Is this your favourite in the challenge?'}</T><VoteButton c={challenge} work={w} /></View>}
        {(said || ours) && !more && <Button look="bare" wide icon={ChevronDown} label={said && w.views.length ? `See what ${plural(w.views.length, 'other')} saw, and more` : 'More about this work'} onPress={() => setMore(true)} />}
        {more && <>
        {!ours && w.views.length > 0 && <View><Heading size={18}>What others saw</Heading>{w.views.map((c) => <One key={c.id} c={c} w={w} />)}</View>}
        {w.original && <WorkLink work={w.original} over="Made in answer to" under={w.original.owner.displayName} />}
        {w.interpretations.length > 0 && <View style={{ gap: 12 }}><Heading size={18}>Answered with {w.interpretations.length === 1 ? 'a new piece' : `${w.interpretations.length} new pieces`}</Heading><Rail width={150}>{w.interpretations.map((x) => <WorkTile key={x.id} work={x} height={150} below={mine ? (y) => <T accessibilityRole="button" size={13} color={C.muted} onPress={() => act(() => api.unlinkInterpretation(y.id), 'It’s no longer linked to your work.')} style={{ paddingVertical: 8, textDecorationLine: 'underline' }}>Unlink from mine</T> : undefined} />)}</Rail></View>}
        {!ours && !w.hidden && w.feeling !== 'create' && <Button look="quiet" wide icon={Brush} label="Answer it with a piece of your own" onPress={() => gate(() => nav.push('Share', { interpret: w.id }))} />}
        <View style={{ gap: 6 }}>
          {!!w.description && <T size={15} selectable>{w.description}</T>}
          {w.picked && <Picked work={w} />}
          {(w.theatre || w.membersOnly) && <View style={{ flexDirection: 'row', gap: 6 }}>{w.membersOnly && <View style={{ marginTop: 4 }}><Lock size={15} color={C.ink} /></View>}<T style={{ flex: 1 }}>{w.theatre ? <>{w.membersOnly ? 'Only for members of ' : 'On the canvas at '}<Go onPress={() => nav.push('Theatre', { id: w.theatre!.id })}>{w.theatre.name}</Go></> : 'Its theatre has closed, so only you can see this'}</T></View>}
          {w.place && <T>Made at <Go onPress={() => nav.push('Place', { id: w.place!.id })}>{w.place.name}</Go></T>}
          {w.showcases.length > 0 && <T>Shown in {w.showcases.map((x, i) => <T key={x.id}>{i > 0 && ', '}<Go onPress={() => nav.push('Showcase', { id: x.id })}>{x.title}</Go></T>)}</T>}
          {w.challenge && <T>Made for <Go onPress={() => nav.push('Challenge', { id: w.challenge!.id })}>{w.challenge.title}</Go></T>}
          <T color={C.muted}>{w.discipline}{w.ai && `. ${AI_LABELS[w.ai]}`}{w.noAiTraining ? '. No AI training.' : w.ai && '.'}</T>
          {w.tags.length > 0 && <Row style={{ columnGap: 16, rowGap: 0 }}>{w.tags.map((t) => <T key={t} accessibilityRole="link" color={C.main} onPress={() => (me?.onboarded ? nav.navigate('Discover', { tab: 'works', q: `#${t}` }) : nav.navigate('SignIn'))} style={{ paddingVertical: 8 }}>#{t}</T>)}</Row>}
        </View>
        <Comments w={w} now={comment} />
        <View style={{ marginTop: 14 }}>
          <Section title="Collected in" show={w.inCollections.length}><CollectionList cs={w.inCollections} /></Section>
          <Section title={mine ? 'More from you' : `More from ${name}`} show={w.moreByOwner.length}><Wall works={w.moreByOwner} /></Section>
        </View>
        {mine && <Button wide look="quiet" icon={Users} label="Meet people who fit" onPress={() => nav.navigate('Meet')} />}
        </>}
      </View>
      {w.mediaKind !== 'text' && <Beam wide={width} />}
      {after && <View style={{ paddingBottom: inset.bottom }}>{after}</View>}
      {open === 'menu' && <Menu title={w.title} onClose={close} items={[
        ...(!said && !ours ? [...(!w.hidden ? [{ label: 'Share', icon: Send, onPress: () => { share('work', `/w/${w.id}`, w.title); } }] : []), { label: 'Keep in a collection', icon: Bookmark, onPress: () => gate(() => setOpen('collect')) }, ...(!more ? [{ label: 'More about this work', icon: ChevronDown, onPress: () => setMore(true) }] : [])] : []),
        ...(!w.hidden ? [{ label: pinned ? 'Take off the top of my page' : 'Put at the top of my page', icon: Pin, onPress: () => gate(() => act(() => api.setPinned(w.id, !pinned), pinned ? 'Off the top of your page.' : 'At the top of your page.')) }] : []),
        ...(mine ? [...(!w.hidden ? [{ label: 'Who made this with you', icon: UsersRound, onPress: () => setOpen('makers') }] : []), { label: 'Edit work', icon: Pencil, onPress: () => setOpen('edit') }, { label: 'Delete work', icon: Trash2, danger: true, onPress: () => setOpen('delete') }] : w.isMaker ? [{ label: 'Take my name off', icon: UserMinus, danger: true, onPress: () => act(() => api.removeMaker(w.id, me!.id), 'Your name is off this work.') }] : [{ label: 'Report work', icon: Flag, onPress: () => gate(() => setOpen('report')) }]),
      ]} />}
      {open === 'makers' && <MakersSheet w={w} onClose={close} />}
      {open === 'collect' && <CollectSheet work={w} onClose={close} />}
      {open === 'report' && <ReportSheet type="work" id={w.id} what="this work" onClose={close} />}
      {open === 'edit' && <EditWork w={w} onClose={close} />}
      {open === 'delete' && <Confirm title="Delete this work?" action="Delete" onClose={close} onYes={() => { close(); act(async () => { await api.deleteWork(w.id); nav.goBack(); }, 'Deleted.'); }}>It will disappear from KALA and from every collection it’s in. Interpretations of it stay, without the link. This can’t be undone.</Confirm>}
    </>
  );
}

/** What the artist said it means. */
const Meaning = ({ w, name, onEdit }: { w: WorkDetail; /** The owner's, for someone who made it with them. */ name?: string; onEdit: () => void }) =>
  name ? !!w.meaning && <Quiet><T size={13} w={600} color={C.muted}>What it means to {name}</T><T head size={18} style={{ lineHeight: 25 }}>{w.meaning}</T></Quiet> : <Pressable accessibilityRole="button" onPress={onEdit}><Quiet><T size={13} w={600} color={C.muted}>What it means to you</T>{w.meaning ? <T head size={18} style={{ lineHeight: 25 }}>{w.meaning}</T> : <T color={C.main} w={600}>Add it</T>}</Quiet></Pressable>;

function EditWork({ w, onClose }: { w: WorkDetail; onClose: () => void }) {
  const { act } = useAct(), [busy, setBusy] = useState(false), [membersOnly, setMembersOnly] = useState(w.membersOnly), [placeId, setPlaceId] = useState(w.place?.id ?? null);
  const [draft, setDraft] = useState<WorkDraft>({ title: w.title, description: w.description, discipline: w.discipline, tags: w.tags.join(', '), noAiTraining: w.noAiTraining, body: w.body, meaning: w.meaning ?? '', wantsFeedback: w.wantsFeedback, ai: w.ai ?? '' }), set = (p: Partial<WorkDraft>) => setDraft((d) => ({ ...d, ...p }));
  const { data: theatres } = useScreenQuery({ queryKey: ['theatres', 'edit'], queryFn: () => api.theatres(), enabled: w.membersOnly || !!w.theatreId });
  // In a members-only theatre there's no choice to make.
  const canChoose = (w.membersOnly || !!w.theatreId) && theatres && theatres.find((t) => t.id === w.theatreId)?.visibility !== 'members', written = w.mediaKind === 'text';
  const save = async () => {
    setBusy(true);
    const ok = await act(async () => { await api.updateWork(w.id, { ...toFields(draft, written), ...(placeId !== (w.place?.id ?? null) ? { placeId } : {}), ...(canChoose ? { membersOnly } : {}) }); return true; }, 'Saved.');
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Sheet title="Edit work" onClose={onClose}>
      {written && <WordsInput draft={draft} set={set} />}<WorkInputs draft={draft} set={set} />
      {w.theatreId && <PlaceInput theatreId={w.theatreId} value={placeId} onChange={setPlaceId} />}
      {canChoose && <Check on={membersOnly} onChange={setMembersOnly}>{w.theatre ? `Only members of ${w.theatre.name} can see this` : 'Keep this visible to me alone'}</Check>}
      <Button wide busy={busy} label="Save changes" onPress={save} />
    </Sheet>
  );
}

/** Gentle ways to begin, when the artist asked for suggestions. */
const KIND = ['What works for me is ', 'I wonder about ', 'You could try '];
function CommentBox({ workId, parentId, now, invited, onDone }: { now?: boolean; invited?: boolean; workId: string; parentId?: string; onDone?: () => void }) {
  const [body, setBody] = useState(''), [busy, setBusy] = useState(false), { act } = useAct(), gate = useGate();
  const send = () => gate(async () => {
    setBusy(true);
    const ok = await act(async () => { await api.addComment(workId, body, parentId); return true; });
    setBusy(false);
    if (ok) { track('comment', { is_reply: !!parentId }); setBody(''); onDone?.(); }
  });
  return (
    <View style={{ marginVertical: 12, gap: 8 }}>
      <Input accessibilityLabel={parentId ? 'Write a reply' : 'Write a comment'} rows={2} maxLength={1000} autoFocus={!!parentId || now} placeholder={parentId ? 'Write a reply' : 'Write to everyone here'} value={body} onChangeText={setBody} />
      {invited && !body && <Row>{KIND.map((k) => <Button key={k} look="soft" label={`${k.trim()}…`} onPress={() => setBody(k)} />)}</Row>}
      {(!!body || parentId) && <Row style={{ justifyContent: 'flex-end' }}>{onDone && <Button look="bare" label="Cancel" onPress={onDone} />}<Button busy={busy} disabled={!body.trim()} label={parentId ? 'Reply' : 'Comment'} onPress={send} /></Row>}
    </View>
  );
}
function Comments({ w, now }: { w: WorkDetail; now?: boolean }) {
  const { data: me } = useSession();
  return (
  <View style={{ marginTop: 8, borderTopWidth: 1, borderColor: C.line, paddingTop: 22 }}>
    <Heading size={18}>{w.commentCount ? plural(w.commentCount, 'comment') : 'Comments'}</Heading>{w.wantsFeedback && w.ownerId !== me?.id && !w.isMaker && <T color={C.deep} style={{ marginTop: 6 }}>{firstName(w.owner)} would welcome suggestions.</T>}<CommentBox workId={w.id} now={now} invited={w.wantsFeedback && w.ownerId !== me?.id && !w.isMaker} />
    {w.comments.map((c) => <One key={c.id} c={c} w={w} />)}
  </View>
  );
}
function One({ c, w }: { c: CommentView; w: WorkDetail }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), nav = useNav();
  const [open, setOpen] = useState<'reply' | 'report' | null>(null);
  const link = (label: string, onPress: () => void) => <T accessibilityRole="button" size={13} color={C.muted} onPress={onPress} style={{ paddingVertical: 10, paddingRight: 18 }}>{label}</T>;
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
      <Avatar person={c.author} size={36} />
      <View style={{ flex: 1 }}>
        <T><T w={600} onPress={() => nav.push('Profile', { username: c.author.username })}>{c.author.displayName}</T> <T size={13} color={C.muted}>{ago(c.createdAt)}</T></T>
        <T selectable>{c.body}</T>
        <View style={{ flexDirection: 'row' }}>
          {!c.parentId && link('Reply', () => gate(() => setOpen('reply')))}
          {(c.authorId === me?.id || w.ownerId === me?.id) && link('Delete', () => { act(() => api.deleteComment(c.id), 'Comment deleted.'); })}
          {c.authorId !== me?.id && link('Report', () => gate(() => setOpen('report')))}
        </View>
        {open === 'reply' && <CommentBox workId={w.id} parentId={c.id} onDone={() => setOpen(null)} />}
        {open === 'report' && <ReportSheet type="comment" id={c.id} what="this comment" onClose={() => setOpen(null)} />}
        {c.replies.map((r) => <One key={r.id} c={r} w={w} />)}
      </View>
    </View>
  );
}
