import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { CalendarDays, Ellipsis, Flag, GalleryHorizontal, Layers, LayoutDashboard, Lock, LogOut, Megaphone, Pencil, Plus, QrCode, Shapes, Star, Trash2, Trophy, Users, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DISCIPLINES, type Profile, type TheatreCard, type TheatreDetail, type TheatreRole, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { starOf } from '@kala/business-logic';
import { api, plural, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C, HUES, tintOf } from '../theme';
import { Block, Shape } from '../components/blocks';
import { asPieces, canvases, Quilt } from '../components/canvas';
import { ChallengePanel, ChallengeRows, CollectionList, Cover, place, Rail, TheatreRow, Apart, WorkTile } from '../components/cards';
import { EventList, EventSheet, useEvents } from '../components/events';
import { ChallengeForm, CollectionForm, ReportSheet, TheatreForm } from '../components/dialogs';
import { Invite } from '../components/Invite';
import { PostUpdate, Updates } from '../components/news';
import { Scrim } from '../components/light';
import { Go, Heading, T } from '../components/text';
import { ShowcaseForm, ShowcaseTile } from '../components/together';
import { Avatar, Button, Chip, Confirm, Empty, IconButton, Input, Load, Menu, Notice, Page, Picture, Section, Sheet, Tabs, Tile2, Tiles, Tip, Title } from '../components/ui';

const SHOWS = { theatres: 'Theatres', clubs: 'Clubs', events: 'Events' }, ABOUT = { theatres: 'A theatre is your university, city or group on KALA. Its people make a canvas together. Join as many as you like.', clubs: 'Dance, film, poetry: smaller groups inside a theatre, with a stage of their own.', events: 'What’s coming up in theatres and clubs. Others see how many are going, never who.' };
/** Theatres, their clubs and what's coming up, side by side, so nobody has to open a theatre to find a club. */
export function Theatres({ route: { params } }: Props<'AllTheatres'>) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), nav = useNav();
  const [creating, setCreating] = useState(false), [find, setFind] = useState('');
  const q = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const [picked, setPicked] = useState(params?.show ?? 'theatres'), events = useEvents(), show = picked === 'events' && events.isError ? 'theatres' : picked;
  const list = (ts: TheatreCard[]) => <View style={{ gap: 14 }}>{ts.map((t) => <House key={t.id} t={t} />)}</View>;
  return (
    <Page>
      <Title tip={ABOUT[show]}>{SHOWS[show]}</Title>
      <Tabs tabs={(['theatres', 'clubs', ...(events.isError ? [] : ['events' as const])] as const).map((k) => [k, SHOWS[k]] as const)} now={show} onChange={setPicked} />
      {show === 'clubs' ? <Load q={q}>{(all) => <AllClubs all={all} />}</Load> : show === 'events' ? <><AddEvent all={q.data ?? []} /><Load q={events}>{(es) => {
        const mine = es.filter((e) => e.going), rest = es.filter((e) => !e.going);
        return es.length ? <><Section title="You’re going" show={mine.length}><EventList es={mine} /></Section><Section title={mine.length ? 'Also coming up' : 'Coming up'} show={rest.length}><EventList es={rest} /></Section></> : <Empty title="Nothing coming up yet" />;
      }}</Load></> : <>
      <Input accessibilityLabel="Find a theatre" placeholder="Find your university, city or club" value={find} onChangeText={setFind} style={{ marginBottom: 26 }} />
      <Load q={q}>{(all) => {
        const word = find.trim().toLowerCase(), found = all.filter((t) => `${t.name} ${t.partOf?.name ?? ''} ${place(t)}`.toLowerCase().includes(word)), mine = found.filter((t) => t.role), rest = found.filter((t) => !t.role && (!t.partOf || !!word));
        return <>
          <Section title="Yours" show={mine.length}>{list(mine)}</Section><Section title={mine.length ? 'More to join' : 'Find yours'} show={rest.length}>{list(rest)}</Section>
          {!found.length && <T center color={C.muted} style={{ marginBottom: 24 }}>{all.length ? 'No theatre matches that yet.' : 'No theatres yet.'}</T>}
        </>;
      }}</Load>
      <View style={{ borderRadius: 16, backgroundColor: C.soft, padding: 18, gap: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T head size={18}>Can’t find yours?</T><Tip title="Open a theatre">Open one for your university, workplace or friends. You run it, and you choose who can join.</Tip></View><Button icon={Plus} label="Open a theatre" onPress={() => gate(() => setCreating(true))} /></View>
      </>}
      {creating && <Sheet title="Open a theatre" onClose={() => setCreating(false)}><TheatreForm submit="Open theatre" onSubmit={async (f) => { const id = await act(() => api.createTheatre(f), 'Your theatre is open. You’re its director.'); if (id) { track('theatre_create', { kind: f.kind }); setCreating(false); nav.push('Theatre', { id }); } }} /></Sheet>}
    </Page>
  );
}

function AllClubs({ all }: { all: TheatreCard[] }) {
  const nav = useNav(), [asking, setAsking] = useState(false), clubs = all.filter((t) => t.partOf), mine = clubs.filter((c) => c.role), rest = clubs.filter((c) => !c.role), homes = all.filter((t) => t.role && !t.partOf);
  const list = (ts: TheatreCard[]) => <View style={{ gap: 14 }}>{ts.map((t) => <House key={t.id} t={t} />)}</View>, start = (id: string) => nav.push('Room', { id, room: 'clubs', start: true });
  return <>
    {homes[0] && <Button wide big icon={Plus} label="Start a club" onPress={() => (homes.length > 1 ? setAsking(true) : start(homes[0]!.id))} style={{ marginBottom: 24 }} />}
    {!clubs.length && <Empty title="No clubs yet">{!homes.length && 'Join a theatre to start one.'}</Empty>}
    <Section title="Your clubs" show={mine.length}>{list(mine)}</Section><Section title={mine.length ? 'More clubs' : 'Find a club'} show={rest.length}>{list(rest)}</Section>
    {asking && <Menu title="In which theatre?" onClose={() => setAsking(false)} items={homes.map((t) => ({ label: t.name, icon: Shapes, onPress: () => start(t.id) }))} />}
  </>;
}
/** For anyone who directs a theatre or a club. */
function AddEvent({ all }: { all: TheatreCard[] }) {
  const [open, setOpen] = useState(false), hosts = all.filter((t) => t.role === 'director');
  if (!hosts.length) return null;
  return <><Button wide big icon={Plus} label="Add an event" onPress={() => setOpen(true)} style={{ marginBottom: 24 }} />{open && <EventSheet hosts={hosts} onClose={() => setOpen(false)} />}</>;
}

/** A theatre as a small canvas of its own, with its name under it. */
export function House({ t, action }: { t: TheatreCard; action?: ReactNode }) {
  const nav = useNav(), [back, front] = tintOf(t.id);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${t.name}, ${plural(t.memberCount, 'member')}`} onPress={() => nav.push('Theatre', { id: t.id })} style={({ pressed }) => ({ height: 200, borderRadius: 26, overflow: 'hidden', backgroundColor: C.surface, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ flex: 1, flexDirection: 'row', gap: 3 }}>{t.covers.length ? t.covers.slice(0, 3).map((u, i) => <Picture key={i} uri={u} style={{ flex: i ? 1 : 1.8, height: 200 }} />) : <View style={{ flex: 1, backgroundColor: back, alignItems: 'flex-end', paddingRight: 22 }}><T head size={120} color={front} maxFontSizeMultiplier={1} style={{ opacity: 0.28, lineHeight: 150 }}>{[...t.name][0]}</T></View>}</View>
      <Scrim from={0.3} strong={0.95} color="#1a1433" />
      <View style={{ position: 'absolute', left: 18, right: 14, bottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}><View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T head size={21} numberOfLines={1} style={{ flexShrink: 1 }}>{t.name}</T>{t.visibility === 'members' && <Lock size={15} color={C.deep} />}</View><T size={13} color={C.deep} numberOfLines={1}>{[t.partOf ? `Club in ${t.partOf.name}` : t.city || place(t), plural(t.memberCount, 'member')].join(', ')}</T></View>{action}</View>
    </Pressable>
  );
}

const useTheatre = (id: string) => { const { data: me } = useSession(); return useScreenQuery({ queryKey: ['theatre', id, me?.id], queryFn: () => api.theatre(id) }); };
const useNotices = (t: TheatreDetail) => { const { data: me } = useSession(); return useScreenQuery({ queryKey: ['updates', t.id, me?.id], queryFn: () => api.updates(t.id), enabled: t.canWatch }); };

export function Theatre({ route: { params } }: Props<'Theatre'>) {
  const q = useTheatre(params.id);
  return q.data ? <Building t={q.data} code={params.code} /> : <Page><Load q={q}>{() => null}</Load></Page>;
}

/** What a theatre's people made together comes first, then who they are and what's on. */
function Building({ t, code }: { t: TheatreDetail; code?: string }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), inset = useSafeAreaInsets(), { width } = useWindowDimensions();
  const [open, setOpen] = useState<'edit' | 'delete' | 'leave' | 'report' | 'invite' | 'star' | 'menu' | null>(null), close = () => setOpen(null);
  const { data: notices } = useNotices(t), star = starOf(t), what = t.partOf ? 'club' : 'theatre', go = (room: RoomName) => () => nav.push('Room', { id: t.id, room });
  const invited = !t.needsInvite || !!code, canJoin = !t.role && invited && (!t.partOf || t.partOf.joined || !t.partOf.needsInvite), showing = t.showcases.find((s) => s.state === 'open');
  const join = () => gate(async () => { if (await act(async () => { await api.joinTheatre(t.id, code); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: !!code }); });
  const { data: events } = useEvents(t.id, t.canWatch), made = canvases(t.works), top = made[0]?.works ?? [];
  // Whoever the directors put on stage leads the canvas.
  const lead = star?.kind === 'work' && star.work.thumbUrl ? [star.work, ...top.filter((w) => w.id !== star.work.id)] : top;
  return (
    <Page bare back={HUES.cream.back}>
      {t.hidden && <View style={{ padding: 16 }}><Notice>KALA has hidden this theatre. Only its directors and KALA moderators can see it.</Notice></View>}
      {lead.length > 0 && <View><Quilt pieces={asPieces(lead)} wide={width} max={360} onOpen={(p) => nav.push('Work', { id: p.id })} /><Scrim from={0.4} /></View>}
      <Block hue="violet" cuts={!lead.length && <><Shape cut="beam" size={210} color={HUES.violet.b} style={{ left: -60, top: -10 }} /><Shape cut="quarter" size={150} color={HUES.violet.a} style={{ right: -24, top: -24 }} /><Shape cut="ring" size={62} color={C.main} middle={C.canvas} style={{ right: 104, top: 4 }} /></>} style={[{ padding: 16, gap: 12, paddingBottom: 46 }, lead.length ? { paddingTop: 2 } : { paddingTop: 26 }]}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-end' }}><Heading size={34} style={{ flex: 1, lineHeight: 38 }}>{t.name}</Heading>{!!t.role && !!t.about && <Tip title={t.name}>{t.about}</Tip>}<IconButton label={`More about this ${what}`} icon={Ellipsis} onPress={() => setOpen('menu')} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -8 }}>{t.visibility === 'members' && <Lock size={15} color={C.muted} />}<T color={C.muted}>{[t.partOf ? t.city : place(t), plural(t.memberCount, 'member')].filter(Boolean).join(', ')}</T></View>
        {t.partOf && <T>A club in <Go onPress={() => nav.push('Theatre', { id: t.partOf!.id })}>{t.partOf.name}</Go></T>}
        {!t.role && !!t.about && <T size={15}>{t.about}</T>}
        {canJoin && <><Button big wide label={`Join this ${what}`} onPress={join} /><T center size={13} color={C.muted}>{t.partOf && !t.partOf.joined && `You’ll join ${t.partOf.name} too. `}{t.visibility === 'public' ? 'Anyone signed in' : 'Other members'} can see you belong.</T></>}
        {!t.role && !canJoin && <T center color={C.muted} style={{ paddingVertical: 8 }}>{invited ? `To join this club, join ${t.partOf?.name} first.` : 'To join, ask a member for the invite link.'}</T>}
      </Block>
      <View style={{ padding: 16, paddingTop: 0, marginTop: t.role ? -28 : 16, paddingBottom: inset.bottom + 40, gap: 12 }}>
        {t.role && <View style={{ flexDirection: 'row', gap: 10 }}><Button big icon={Plus} label="Add here" onPress={() => nav.push('Share', { theatre: t.id })} style={{ flex: 1 }} /><Button big look="white" icon={QrCode} label="Invite" onPress={() => setOpen('invite')} style={{ flex: 1 }} /></View>}
        {!t.canWatch ? <Empty title={`Only members see this ${what}’s canvas`} /> : <>
          {star?.kind === 'challenge' && <ChallengePanel c={star.challenge} inside />}
          {showing && <ShowcaseTile s={showing} inside />}
          {!!events?.length && <View style={{ marginTop: 10, gap: 12 }}><Heading size={21} color={C.night}>Coming up</Heading><EventList es={events.slice(0, 1)} inside={t.id} /></View>}
          {made.length > 1 && <View style={{ marginTop: 10 }}><Heading size={21} color={C.night} style={{ marginBottom: 12 }}>Canvases made here</Heading><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>{made.map((c) => <Pressable key={c.works[0]!.id} accessibilityRole="button" accessibilityLabel={`${c.name}, ${plural(c.works.length, 'piece')}`} onPress={go('works')}><View style={{ height: 150, borderRadius: 14, overflow: 'hidden', backgroundColor: C.surface }}><Quilt pieces={asPieces(c.works)} wide={150} gap={2} small max={150} /></View><T w={600} color={C.night} numberOfLines={1} style={{ marginTop: 8, width: 150 }}>{c.name}</T><T size={13} color={HUES.cream.soft}>{plural(c.works.length, 'piece')}</T></Pressable>)}</ScrollView></View>}
          <View style={{ marginTop: 8 }}><Tiles>
            <Tile2 icon={LayoutDashboard} hue="red" cut="quarter" label="All works" count={t.works.length} onPress={go('works')} />
            {(t.showcases.length > 0 || t.canManage) && <Tile2 icon={GalleryHorizontal} hue="violet" cut="door" label="Showcases" count={t.showcases.length} onPress={go('showcases')} />}
            {(t.collections.length > 0 || !!t.role) && <Tile2 icon={Layers} hue="plum" cut="corner" label="Collections" count={t.collections.length} onPress={go('collections')} />}
            <Tile2 icon={Megaphone} hue="gold" cut="beam" label="Notice board" count={notices?.length} onPress={go('notices')} />
            <Tile2 icon={Trophy} hue="teal" cut="ring" label="Challenges" count={t.challenges.length} onPress={go('challenges')} />
            {!t.partOf && <Tile2 icon={Shapes} hue="pink" cut="door" label="Clubs" count={t.clubs.length} onPress={go('clubs')} />}
            {events && (events.length > 0 || t.canManage) && <Tile2 icon={CalendarDays} hue="red" cut="corner" label="Events" count={events.length} onPress={go('events')} />}
            <Tile2 icon={Users} hue="blue" cut="eye" label="People" count={t.memberCount} onPress={go('people')} />
          </Tiles></View>
        </>}
      </View>
      {open === 'menu' && <Menu title={t.name} onClose={close} items={[
        ...(t.canManage && t.canWatch ? [{ label: 'Choose who’s on stage', icon: Star, onPress: () => setOpen('star') }] : []),
        ...(t.canManage ? [{ label: `Edit ${what}`, icon: Pencil, onPress: () => setOpen('edit') }] : []),
        ...(t.role ? [{ label: 'Leave', icon: LogOut, onPress: () => setOpen('leave') }] : []),
        ...(t.role !== 'director' ? [{ label: `Report ${what}`, icon: Flag, onPress: () => gate(() => setOpen('report')) }] : []),
        ...(t.canManage ? [{ label: `Close ${what}`, icon: Trash2, danger: true, onPress: () => setOpen('delete') }] : []),
      ]} />}
      {open === 'invite' && <Invite theatre={t} onClose={close} />}
      {open === 'star' && <ChooseStar t={t} onClose={close} />}
      {open === 'edit' && <Sheet title={`Edit ${what}`} onClose={close}><TheatreForm initial={t} club={!!t.partOf} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateTheatre(t.id, f); return true; }, 'Saved.')) close(); }} /></Sheet>}
      {open === 'report' && <ReportSheet type="theatre" id={t.id} what={t.name} onClose={close} />}
      {open === 'leave' && <Confirm title={`Leave ${t.name}?`} action="Leave" onClose={close} onYes={() => { close(); act(() => api.leaveTheatre(t.id), 'You’ve left.'); }}>Work you shared here stays here. To take it away, delete it first.{t.clubs.length > 0 && ' You stay in the clubs you’ve joined here until you leave them too.'}{t.needsInvite && ' You’ll need an invite link to come back.'}</Confirm>}
      {open === 'delete' && <Confirm title={`Close this ${what} for good?`} action="Close it" onClose={close} onYes={() => { close(); act(async () => { await api.deleteTheatre(t.id); nav.goBack(); }, 'Closed.'); }}>Its challenges are deleted with it. Public works stay on KALA, and members-only works become visible to their owner alone.{t.clubs.length > 0 && ' Its clubs carry on as theatres of their own.'} This can’t be undone.</Confirm>}
    </Page>
  );
}

type RoomName = Props<'Room'>['route']['params']['room'];
const ROOMS: Record<RoomName, string> = { works: 'All works', showcases: 'Showcases', collections: 'Collections', clubs: 'Clubs', notices: 'Notice board', challenges: 'Challenges', people: 'People', events: 'Events' };
const TIPS: Partial<Record<RoomName, string>> = {
  showcases: 'An exhibition of works from here. People walk through them one at a time. The directors open them.', collections: 'Works gathered around one idea. Any member can start one, and everyone here can add to it.',
  challenges: 'One idea, and everyone’s own answer to it. The directors start them.', notices: 'Meetings, shows and other news from the directors.', clubs: 'Dance, film, poetry: smaller groups with a stage of their own. Any member can start one.', events: 'What’s coming up here. Others see how many are going, never who. The directors add them.',
};
export function Room({ route: { params } }: Props<'Room'>) {
  return <Page><Load q={useTheatre(params.id)}>{(t) => <Inside t={t} room={params.room} start={params.start} />}</Load></Page>;
}
function Inside({ t, room, start }: { t: TheatreDetail; room: RoomName; start?: boolean }) {
  const { data: user } = useSession(), me = user?.id, { act } = useAct(), nav = useNav(), { data: updates } = useNotices(t), events = useEvents(t.id, t.canWatch && room === 'events');
  const [stage, setStage] = useState(''), [open, setOpen] = useState<'challenge' | 'news' | 'club' | 'collection' | 'showcase' | 'event' | null>(start && room === 'clubs' && t.role && !t.partOf ? 'club' : null), close = () => setOpen(null);
  const [releasing, setReleasing] = useState<TheatreCard | null>(null), [person, setPerson] = useState<{ p: Profile; role: TheatreRole } | null>(null);
  const running = t.challenges.filter((c) => c.state === 'open'), others = t.challenges.filter((c) => c.state !== 'open');
  const stages = DISCIPLINES.filter((d) => t.works.some((w) => w.discipline === d)), shown = t.works.filter((w) => !stage || w.discipline === stage);
  const pick = t.canManage ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} icon={Star} label={w.picked ? 'Unpick' : 'Pick'} accessibilityLabel={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onPress={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer picked.' : `Picked. ${w.owner.displayName} is told.`)} style={{ marginTop: 6 }} /> : undefined;
  return (
    <>
      <Title sub={`In ${t.name}`} tip={TIPS[room]}>{ROOMS[room]}</Title>
      {room === 'works' && <>
        <Section title="Audience’s choice" show={t.works.length > 3 ? t.loved.length : 0}><Rail width={210}>{t.loved.map((w) => <WorkTile key={w.id} work={w} height={210} />)}</Rail></Section>
        {stages.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 18 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>{['', ...stages].map((d) => <Chip key={d} label={d || 'All'} on={stage === d} onPress={() => setStage(d)} />)}</ScrollView>}
        {shown.length ? <Apart key={stage} works={shown} below={pick} /> : <Empty title="The canvas is waiting" action={t.role ? <Button label="Share here" onPress={() => nav.push('Share', { theatre: t.id })} /> : undefined} />}
      </>}
      {room === 'showcases' && <>
        {t.canManage && t.works.length > 0 && <Button wide big icon={Plus} label="New showcase" onPress={() => setOpen('showcase')} style={{ marginBottom: 24 }} />}
        {t.showcases.length ? <View style={{ gap: 20 }}>{t.showcases.map((s) => <ShowcaseTile key={s.id} s={s} inside />)}</View> : <Empty title="No showcases yet" />}
      </>}
      {room === 'collections' && <>
        {t.role && <Button wide big icon={Plus} label="New collection" onPress={() => setOpen('collection')} style={{ marginBottom: 24 }} />}
        {t.collections.length ? <CollectionList cs={t.collections} owner={false} /> : <Empty title="No collections yet" />}
      </>}
      {room === 'challenges' && <>
        {t.canManage && <Button wide big icon={Plus} label="New challenge" onPress={() => setOpen('challenge')} style={{ marginBottom: 24 }} />}
        {running.length > 0 && <View style={{ gap: 16, marginBottom: 32 }}>{running.map((c) => <ChallengePanel key={c.id} c={c} inside />)}</View>}
        <Section title="Other challenges" show={others.length}><ChallengeRows cs={others} inside /></Section>
        {!t.challenges.length && <Empty title="No challenges yet" />}
      </>}
      {room === 'notices' && <>
        {t.canManage && <Button wide big icon={Plus} label="Post a notice" onPress={() => setOpen('news')} style={{ marginBottom: 24 }} />}
        {updates?.length ? <Updates updates={updates} inside /> : <Empty title="No notices yet" />}
      </>}
      {room === 'clubs' && <>
        {t.role && <Button wide big icon={Plus} label="Start a club" onPress={() => setOpen('club')} style={{ marginBottom: 12 }} />}
        {t.clubs.length ? t.clubs.map((c) => <TheatreRow key={c.id} t={c} more={t.canManage ? <IconButton label={`Take ${c.name} off this page`} icon={X} color={C.muted} onPress={() => setReleasing(c)} /> : undefined} />) : <Empty title="No clubs yet" />}
      </>}
      {room === 'events' && <>
        {t.canManage && <Button wide big icon={Plus} label="Add an event" onPress={() => setOpen('event')} style={{ marginBottom: 24 }} />}
        <Load q={events}>{(es) => (es.length ? <EventList es={es} inside={t.id} /> : <Empty title="Nothing coming up yet" />)}</Load>
      </>}
      {room === 'people' && t.people.map(({ person: p, role }) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: p.username })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}><Avatar person={p} size={54} /><View style={{ flex: 1 }}><T size={15} w={600} numberOfLines={1}>{p.displayName}</T><T color={C.muted} numberOfLines={1}>{role === 'director' ? 'Director' : p.disciplines.slice(0, 2).join(', ')}</T></View></Pressable>
          {t.canManage && p.id !== me && <IconButton label={`Manage ${p.displayName}`} icon={Ellipsis} onPress={() => setPerson({ p, role })} />}
        </View>))}
      {person && <Menu title={person.p.displayName} onClose={() => setPerson(null)} items={[
        { label: person.role === 'director' ? 'Make a member' : 'Make a director', icon: Star, onPress: () => act(() => api.setTheatreRole(t.id, person.p.id, person.role === 'director' ? 'member' : 'director'), person.role === 'director' ? `${person.p.displayName} is a member now.` : `${person.p.displayName} is a director now.`) },
        ...(person.role === 'member' ? [{ label: 'Remove', icon: Trash2, danger: true, onPress: () => act(() => api.setTheatreRole(t.id, person.p.id, 'removed'), `${person.p.displayName} is no longer a member.`) }] : []),
      ]} />}
      {open === 'challenge' && <Sheet title="New challenge" onClose={close}><ChallengeForm theatre={t} submit="Create challenge" onSubmit={async (f) => { const id = await act(() => api.createChallenge(f, t.id)); if (id) { close(); nav.push('Challenge', { id }); } }} /></Sheet>}
      {open === 'showcase' && <ShowcaseForm theatreId={t.id} onClose={close} onSaved={(id) => { close(); nav.push('Showcase', { id }); }} />}
      {open === 'collection' && <Sheet title="New collection" onClose={close}><CollectionForm theatreId={t.id} submit="Create collection" onSubmit={async (f) => { const id = await act(() => api.createCollection(f)); if (id) { track('collection_create', { source: 'theatre' }); close(); nav.push('Collection', { id }); } }} /></Sheet>}
      {open === 'news' && <PostUpdate kind="update" theatre={t} onClose={close} />}
      {open === 'event' && <EventSheet hosts={[t]} onClose={close} />}
      {open === 'club' && <Sheet title={`Start a club in ${t.name}`} onClose={close}><TheatreForm home={t} submit="Start club" onSubmit={async (f) => { const id = await act(() => api.createTheatre(f, t.id), 'Your club is open. You’re its director.'); if (id) { track('theatre_create', { kind: 'club' }); close(); nav.push('Theatre', { id }); } }} /></Sheet>}
      {releasing && <Confirm title={`Take ${releasing.name} off this page?`} action="Take it off" onClose={() => setReleasing(null)} onYes={() => { const c = releasing; setReleasing(null); act(() => api.releaseClub(c.id), `${c.name} is a theatre of its own now.`); }}>It carries on as a theatre of its own, with the same people and works. Only a new club can be added here, so it can’t be put back.</Confirm>}
    </>
  );
}

function ChooseStar({ t, onClose }: { t: TheatreDetail; onClose: () => void }) {
  const { act } = useAct(), open = t.challenges.filter((c) => c.state === 'open');
  const choose = async (star: TheatreDetail['star']) => { if (await act(async () => { await api.setStar(t.id, star); return true; }, star ? 'Now on stage.' : 'KALA chooses from now on.')) onClose(); };
  const edge = (kind: 'work' | 'challenge', id: string) => ({ borderWidth: 3, borderColor: t.star?.kind === kind && t.star.id === id ? C.main : 'transparent' });
  return (
    <Sheet title="Who’s on stage now?" tip="One work or one running challenge stands at the top of the page. When you choose a work, its maker is told." onClose={onClose}>
      {open.map((c) => <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: t.star?.id === c.id }} onPress={() => choose({ kind: 'challenge', id: c.id })} style={[{ borderRadius: 12, backgroundColor: C.soft, paddingHorizontal: 14, paddingVertical: 11 }, edge('challenge', c.id)]}><T w={600}>{c.title}</T></Pressable>)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{t.works.map((w) => <View key={w.id} style={{ width: '33.33%', padding: 4 }}><Pressable accessibilityRole="button" accessibilityState={{ selected: t.star?.id === w.id }} accessibilityLabel={`${w.title} by ${w.owner.displayName}`} onPress={() => choose({ kind: 'work', id: w.id })} style={[{ aspectRatio: 1, borderRadius: 6, overflow: 'hidden' }, edge('work', w.id)]}><Cover work={w} mini /></Pressable></View>)}</View>
      {t.star && <Button look="quiet" wide label="Let KALA choose" onPress={() => choose(null)} />}
    </Sheet>
  );
}
