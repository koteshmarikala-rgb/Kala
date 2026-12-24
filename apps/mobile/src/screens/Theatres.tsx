import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { ChevronRight, Ellipsis, Flag, GalleryHorizontal, Layers, LayoutDashboard, Lock, LogOut, Megaphone, Pencil, Plus, QrCode, Shapes, Star, Trash2, Trophy, Users, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DISCIPLINES, type Profile, type TheatreCard, type TheatreDetail, type TheatreRole, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { starOf } from '@kala/business-logic';
import { api, plural, timing, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C, tintOf } from '../theme';
import { asPieces, canvases, Quilt } from '../components/canvas';
import { ChallengePanel, ChallengeRows, CollectionList, Cover, place, Rail, TheatreRow, Wall, WorkTile } from '../components/cards';
import { ChallengeForm, CollectionForm, ReportSheet, TheatreForm } from '../components/dialogs';
import { Invite } from '../components/Invite';
import { PostUpdate, Updates } from '../components/news';
import { Go, Heading, T } from '../components/text';
import { ShowcaseForm, ShowcaseTile } from '../components/together';
import { Avatar, Button, Chip, Confirm, Empty, IconButton, Input, Load, Menu, Notice, Page, Picture, Section, Sheet, type Icon } from '../components/ui';

export function Theatres() {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), nav = useNav();
  const [creating, setCreating] = useState(false), [find, setFind] = useState('');
  const q = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const list = (ts: TheatreCard[]) => <View style={{ gap: 14 }}>{ts.map((t) => <House key={t.id} t={t} />)}</View>;
  return (
    <Page>
      <Input accessibilityLabel="Find a theatre" placeholder="Find your university, city or club" value={find} onChangeText={setFind} style={{ marginBottom: 26 }} />
      <Load q={q}>{(all) => {
        const word = find.trim().toLowerCase(), found = all.filter((t) => `${t.name} ${t.partOf?.name ?? ''} ${place(t)}`.toLowerCase().includes(word)), mine = found.filter((t) => t.role), rest = found.filter((t) => !t.role && (!t.partOf || !!word));
        return <>
          <Section title="Yours" show={mine.length}>{list(mine)}</Section><Section title={mine.length ? 'More to join' : 'Find yours'} show={rest.length}>{list(rest)}</Section>
          {!found.length && <T center color={C.muted} style={{ marginBottom: 24 }}>{all.length ? 'No theatre matches that yet.' : 'No theatres yet.'}</T>}
        </>;
      }}</Load>
      <View style={{ borderRadius: 16, backgroundColor: C.soft, padding: 18, gap: 12 }}><T size={17}>Can’t find yours? Open one for your university, workplace or friends.</T><Button icon={Plus} label="Open a theatre" onPress={() => gate(() => setCreating(true))} /></View>
      {creating && <Sheet title="Open a theatre" onClose={() => setCreating(false)}><TheatreForm submit="Open theatre" onSubmit={async (f) => { const id = await act(() => api.createTheatre(f), 'Your theatre is open. You’re its director.'); if (id) { track('theatre_create', { kind: f.kind }); setCreating(false); nav.push('Theatre', { id }); } }} /></Sheet>}
    </Page>
  );
}

/** A theatre as a small canvas of its own, with its name under it. */
export function House({ t, action }: { t: TheatreCard; action?: ReactNode }) {
  const nav = useNav(), [back, front] = tintOf(t.id);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${t.name}, ${plural(t.memberCount, 'member')}`} onPress={() => nav.push('Theatre', { id: t.id })} style={({ pressed }) => ({ borderRadius: 20, overflow: 'hidden', backgroundColor: C.surface, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ height: 120, flexDirection: 'row', gap: 3 }}>{t.covers.length ? t.covers.slice(0, 3).map((u, i) => <Picture key={i} uri={u} style={{ flex: i ? 1 : 1.6, height: 120 }} />) : <View style={{ flex: 1, backgroundColor: back, alignItems: 'center', justifyContent: 'center' }}><T head size={54} color={front}>{[...t.name][0]}</T></View>}</View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}><View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T head size={21} numberOfLines={1} style={{ flexShrink: 1 }}>{t.name}</T>{t.visibility === 'members' && <Lock size={15} color={C.muted} />}</View><T size={15} color={C.muted} numberOfLines={1}>{[t.partOf ? `Club in ${t.partOf.name}` : place(t), plural(t.memberCount, 'member')].join(', ')}</T></View>{action}</View>
    </Pressable>
  );
}

const useTheatre = (id: string) => { const { data: me } = useSession(); return useScreenQuery({ queryKey: ['theatre', id, me?.id], queryFn: () => api.theatre(id) }); };
const useNotices = (t: TheatreDetail) => { const { data: me } = useSession(); return useScreenQuery({ queryKey: ['updates', t.id, me?.id], queryFn: () => api.updates(t.id), enabled: t.canWatch }); };

export function Theatre({ route: { params } }: Props<'Theatre'>) {
  const q = useTheatre(params.id);
  return q.data ? <Building t={q.data} code={params.code} /> : <Page><Load q={q}>{() => null}</Load></Page>;
}

const Line = ({ icon: I, title, text, onPress }: { icon: Icon; title: string; text: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, borderBottomWidth: 1, borderColor: C.line, opacity: pressed ? 0.6 : 1 })}><View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><I size={23} color={C.main} /></View><View style={{ flex: 1 }}><T size={18} w={600}>{title}</T><T size={15} color={C.muted} numberOfLines={2}>{text}</T></View><ChevronRight size={22} color={C.muted} /></Pressable>
);
/** What a theatre's people made together comes first, then who they are and what's on. */
function Building({ t, code }: { t: TheatreDetail; code?: string }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), inset = useSafeAreaInsets(), { width } = useWindowDimensions();
  const [open, setOpen] = useState<'edit' | 'delete' | 'leave' | 'report' | 'invite' | 'star' | 'menu' | null>(null), close = () => setOpen(null);
  const { data: notices } = useNotices(t), star = starOf(t), what = t.partOf ? 'club' : 'theatre', go = (room: RoomName) => () => nav.push('Room', { id: t.id, room });
  const invited = !t.needsInvite || !!code, canJoin = !t.role && invited && (!t.partOf || t.partOf.joined || !t.partOf.needsInvite), running = t.challenges.filter((c) => c.state === 'open'), showing = t.showcases.find((s) => s.state === 'open');
  const join = () => gate(async () => { if (await act(async () => { await api.joinTheatre(t.id, code); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: !!code }); });
  const made = canvases(t.works), top = made[0]?.works ?? [];
  // Whoever the directors put on stage leads the canvas.
  const lead = star?.kind === 'work' && star.work.thumbUrl ? [star.work, ...top.filter((w) => w.id !== star.work.id)] : top;
  return (
    <Page bare>
      {t.hidden && <View style={{ padding: 16 }}><Notice>KALA has hidden this theatre. Only its directors and KALA moderators can see it.</Notice></View>}
      {lead.length > 0 && <Quilt pieces={asPieces(lead)} wide={width} max={300} onOpen={(p) => nav.push('Work', { id: p.id })} />}
      <View style={{ padding: 16, paddingBottom: inset.bottom + 40, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Heading size={31} style={{ flex: 1, lineHeight: 36 }}>{t.name}</Heading><IconButton label={`More about this ${what}`} icon={Ellipsis} onPress={() => setOpen('menu')} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -8 }}>{t.visibility === 'members' && <Lock size={15} color={C.muted} />}<T color={C.muted}>{[t.partOf ? t.city : place(t), plural(t.memberCount, 'member')].filter(Boolean).join(', ')}</T></View>
        {t.partOf && <T>A club in <Go onPress={() => nav.push('Theatre', { id: t.partOf!.id })}>{t.partOf.name}</Go></T>}
        {!!t.about && <T size={17}>{t.about}</T>}
        {canJoin && <><Button big wide label={`Join this ${what}`} onPress={join} /><T center size={14} color={C.muted}>{t.partOf && !t.partOf.joined && `You’ll join ${t.partOf.name} too. `}Members can see who else belongs{t.visibility === 'public' && ', and so can anyone signed in to KALA'}.</T></>}
        {t.role && <View style={{ flexDirection: 'row', gap: 10 }}><Button big icon={Plus} label="Add here" onPress={() => nav.push('Share', { theatre: t.id })} style={{ flex: 1 }} /><Button big look="quiet" icon={QrCode} label="Invite" onPress={() => setOpen('invite')} style={{ flex: 1 }} /></View>}
        {!t.role && !canJoin && <T center color={C.muted} style={{ paddingVertical: 8 }}>{invited ? `To join this club, join ${t.partOf?.name} first.` : 'To join, ask a member for the invite link.'}</T>}
        {!t.canWatch ? <Empty title={`This ${what} is for its members`}>Join to see their canvas.</Empty> : <>
          {star?.kind === 'challenge' && <ChallengePanel c={star.challenge} inside />}
          {showing && <ShowcaseTile s={showing} inside />}
          {made.length > 1 && <View style={{ marginTop: 10 }}><Heading size={23} style={{ marginBottom: 12 }}>Canvases made here</Heading><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>{made.map((c) => <Pressable key={c.works[0]!.id} accessibilityRole="button" accessibilityLabel={`${c.name}, ${plural(c.works.length, 'piece')}`} onPress={go('works')}><View style={{ height: 150, borderRadius: 14, overflow: 'hidden', backgroundColor: C.surface }}><Quilt pieces={asPieces(c.works)} wide={150} gap={2} small max={150} /></View><T w={600} numberOfLines={1} style={{ marginTop: 8, width: 150 }}>{c.name}</T><T size={14} color={C.muted}>{plural(c.works.length, 'piece')}</T></Pressable>)}</ScrollView></View>}
          <View>
            <Line icon={LayoutDashboard} title="All works" text={t.works.length ? plural(t.works.length, 'piece') : 'The first piece goes here'} onPress={go('works')} />
            {(t.showcases.length > 0 || t.canManage) && <Line icon={GalleryHorizontal} title="Showcases" text={t.showcases.length ? t.showcases.map((s) => s.title).join(', ') : 'Turn the best of this place into an exhibition'} onPress={go('showcases')} />}
            {(t.collections.length > 0 || !!t.role) && <Line icon={Layers} title="Collections" text={t.collections.length ? t.collections.map((c) => c.title).join(', ') : 'Gather works around one idea, together'} onPress={go('collections')} />}
            <Line icon={Megaphone} title="Notice board" text={notices?.[0]?.body ?? 'Nothing pinned up yet'} onPress={go('notices')} />
            <Line icon={Trophy} title="Challenges" text={running[0] ? `${running[0].title}, ${timing(running[0])}` : t.challenges.length ? 'See the past ones' : 'None yet'} onPress={go('challenges')} />
            {!t.partOf && <Line icon={Shapes} title="Clubs" text={t.clubs.length ? t.clubs.map((c) => c.name).join(', ') : 'Dance, film, poetry. Any member can start one.'} onPress={go('clubs')} />}
            <Line icon={Users} title="People" text={t.people.slice(0, 3).map(({ person: p }) => p.displayName).join(', ')} onPress={go('people')} />
          </View>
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
export function Room({ route: { params } }: Props<'Room'>) {
  return <Page><Load q={useTheatre(params.id)}>{(t) => <Inside t={t} room={params.room} />}</Load></Page>;
}
function Inside({ t, room }: { t: TheatreDetail; room: RoomName }) {
  const { data: user } = useSession(), me = user?.id, { act } = useAct(), nav = useNav(), { data: updates } = useNotices(t);
  const [stage, setStage] = useState(''), [open, setOpen] = useState<'challenge' | 'news' | 'club' | 'collection' | 'showcase' | null>(null), close = () => setOpen(null);
  const [releasing, setReleasing] = useState<TheatreCard | null>(null), [person, setPerson] = useState<{ p: Profile; role: TheatreRole } | null>(null);
  const running = t.challenges.filter((c) => c.state === 'open'), others = t.challenges.filter((c) => c.state !== 'open');
  const stages = DISCIPLINES.filter((d) => t.works.some((w) => w.discipline === d)), shown = t.works.filter((w) => !stage || w.discipline === stage);
  const pick = t.canManage ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} icon={Star} label={w.picked ? 'Unpick' : 'Pick'} accessibilityLabel={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onPress={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer picked.' : `Picked. ${w.owner.displayName} is told.`)} style={{ marginTop: 6 }} /> : undefined;
  return (
    <>
      <T color={C.muted} style={{ marginTop: -6, marginBottom: 14 }}>In {t.name}</T>
      {room === 'works' && <>
        <Section title="Audience’s choice" show={t.works.length > 3 ? t.loved.length : 0}><Rail width={210}>{t.loved.map((w) => <WorkTile key={w.id} work={w} height={210} />)}</Rail></Section>
        {stages.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 18 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>{['', ...stages].map((d) => <Chip key={d} label={d || 'All'} on={stage === d} onPress={() => setStage(d)} />)}</ScrollView>}
        {shown.length ? <Wall key={stage} works={shown} below={pick} /> : <Empty title="The canvas is waiting" action={t.role ? <Button label="Share here" onPress={() => nav.push('Share', { theatre: t.id })} /> : undefined}>{t.role ? 'Share something, or invite the people whose work you’d like to see here.' : 'Come back soon.'}</Empty>}
      </>}
      {room === 'showcases' && <>
        {t.canManage && t.works.length > 0 && <Button wide big icon={Plus} label="New showcase" onPress={() => setOpen('showcase')} style={{ marginBottom: 24 }} />}
        {t.showcases.length ? <View style={{ gap: 20 }}>{t.showcases.map((s) => <ShowcaseTile key={s.id} s={s} inside />)}</View> : <Empty title="No showcases yet">{t.canManage ? 'Choose works, put them in order, and people walk through them one at a time.' : 'The directors can open one.'}</Empty>}
      </>}
      {room === 'collections' && <>
        {t.role && <Button wide big icon={Plus} label="New collection" onPress={() => setOpen('collection')} style={{ marginBottom: 24 }} />}
        {t.collections.length ? <CollectionList cs={t.collections} owner={false} /> : <Empty title="No collections yet">Gather works around one idea. Any member can start one, and everyone can add to it.</Empty>}
      </>}
      {room === 'challenges' && <>
        {t.canManage && <Button wide big icon={Plus} label="New challenge" onPress={() => setOpen('challenge')} style={{ marginBottom: 24 }} />}
        {running.length > 0 && <View style={{ gap: 16, marginBottom: 32 }}>{running.map((c) => <ChallengePanel key={c.id} c={c} inside />)}</View>}
        <Section title="Other challenges" show={others.length}><ChallengeRows cs={others} inside /></Section>
        {!t.challenges.length && <Empty title="No challenges yet">One idea, and everyone’s own answer to it. {t.canManage ? 'Start the first.' : 'The directors can start one.'}</Empty>}
      </>}
      {room === 'notices' && <>
        {t.canManage && <Button wide big icon={Plus} label="Post a notice" onPress={() => setOpen('news')} style={{ marginBottom: 24 }} />}
        {updates?.length ? <Updates updates={updates} inside /> : <Empty title="No notices yet">{t.canManage ? 'Tell your members about the next meeting, show or idea.' : 'Meetings, shows and other news will be here.'}</Empty>}
      </>}
      {room === 'clubs' && <>
        {t.role && <Button wide big icon={Plus} label="Start a club" onPress={() => setOpen('club')} style={{ marginBottom: 12 }} />}
        {t.clubs.length ? t.clubs.map((c) => <TheatreRow key={c.id} t={c} more={t.canManage ? <IconButton label={`Take ${c.name} off this page`} icon={X} color={C.muted} onPress={() => setReleasing(c)} /> : undefined} />) : <Empty title="No clubs yet">Dance, film, poetry: smaller groups with a stage of their own. Any member can start one.</Empty>}
      </>}
      {room === 'people' && t.people.map(({ person: p, role }) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: p.username })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}><Avatar person={p} size={54} /><View style={{ flex: 1 }}><T size={17} w={600} numberOfLines={1}>{p.displayName}</T><T color={C.muted} numberOfLines={1}>{role === 'director' ? 'Director' : p.disciplines.slice(0, 2).join(', ')}</T></View></Pressable>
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
    <Sheet title="Who’s on stage now?" onClose={onClose}>
      <T color={C.muted}>One work or one running challenge stands at the top of the page. When you choose a work, its maker is told.</T>
      {open.map((c) => <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: t.star?.id === c.id }} onPress={() => choose({ kind: 'challenge', id: c.id })} style={[{ borderRadius: 12, backgroundColor: C.soft, paddingHorizontal: 14, paddingVertical: 11 }, edge('challenge', c.id)]}><T w={600}>{c.title}</T></Pressable>)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{t.works.map((w) => <View key={w.id} style={{ width: '33.33%', padding: 4 }}><Pressable accessibilityRole="button" accessibilityState={{ selected: t.star?.id === w.id }} accessibilityLabel={`${w.title} by ${w.owner.displayName}`} onPress={() => choose({ kind: 'work', id: w.id })} style={[{ aspectRatio: 1, borderRadius: 6, overflow: 'hidden' }, edge('work', w.id)]}><Cover work={w} mini /></Pressable></View>)}</View>
      {t.star && <Button look="quiet" wide label="Let KALA choose" onPress={() => choose(null)} />}
    </Sheet>
  );
}
