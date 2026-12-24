import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ellipsis, Flag, Lock, LogOut, Pencil, Plus, QrCode, Star, Trash2, X } from 'lucide-react-native';
import { DISCIPLINES, type Profile, type TheatreCard, type TheatreDetail, type TheatreRole, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { starOf } from '@kala/business-logic';
import { api, plural, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { ChallengePanel, ChallengeRows, Cover, place, Rail, TheatreRow, Wall, WorkTile } from '../components/cards';
import { ChallengeForm, ReportSheet, TheatreForm } from '../components/dialogs';
import { Invite } from '../components/Invite';
import { PostUpdate, Updates } from '../components/news';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Chip, Confirm, Empty, IconButton, Input, Load, Menu, Notice, Page, Picture, Pill, Row, Section, Sheet, Tabs } from '../components/ui';

const TABS = [['stage', 'On stage'], ['notices', 'Notices'], ['clubs', 'Clubs'], ['people', 'People']] as const;

export function Theatres() {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), nav = useNav();
  const [creating, setCreating] = useState(false), [find, setFind] = useState('');
  const q = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const list = (ts: TheatreCard[]) => <View style={{ marginTop: -10 }}>{ts.map((t) => <TheatreRow key={t.id} t={t} />)}</View>;
  return (
    <Page>
      <Heading size={32} style={{ marginBottom: 14 }}>Theatres</Heading>
      <Input accessibilityLabel="Find a theatre" placeholder="Find your university, city or club" value={find} onChangeText={setFind} style={{ marginBottom: 26 }} />
      <Load q={q}>{(all) => {
        const word = find.trim().toLowerCase(), found = all.filter((t) => `${t.name} ${t.partOf?.name ?? ''} ${place(t)}`.toLowerCase().includes(word)), mine = found.filter((t) => t.role), rest = found.filter((t) => !t.role && (!t.partOf || !!word));
        return <>
          <Section title="Yours" show={mine.length}>{list(mine)}</Section><Section title={mine.length ? 'More to join' : 'Find yours'} show={rest.length}>{list(rest)}</Section>
          {!found.length && <T center color={C.muted} style={{ marginBottom: 24 }}>{all.length ? 'No theatre matches that yet.' : 'No theatres yet.'}</T>}
        </>;
      }}</Load>
      <View style={{ borderRadius: 16, backgroundColor: C.greenSoft, padding: 18, gap: 12 }}><T size={17}>Can’t find yours? Open one for your university, workplace or friends.</T><Button icon={Plus} label="Open a theatre" onPress={() => gate(() => setCreating(true))} /></View>
      {creating && <Sheet title="Open a theatre" onClose={() => setCreating(false)}><TheatreForm submit="Open theatre" onSubmit={async (f) => { const id = await act(() => api.createTheatre(f), 'Your theatre is open. You’re its director.'); if (id) { track('theatre_create', { kind: f.kind }); setCreating(false); nav.push('Theatre', { id }); } }} /></Sheet>}
    </Page>
  );
}

export function Theatre({ route: { params } }: Props<'Theatre'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['theatre', params.id, me?.id], queryFn: () => api.theatre(params.id) });
  return <Page><Load q={q}>{(t) => <Inside t={t} code={params.code} me={me?.id} />}</Load></Page>;
}

function Inside({ t, code, me }: { t: TheatreDetail; code?: string; me?: string }) {
  const { act } = useAct(), gate = useGate(), nav = useNav();
  const [stage, setStage] = useState(''), [open, setOpen] = useState<'edit' | 'delete' | 'leave' | 'report' | 'challenge' | 'news' | 'invite' | 'star' | 'club' | 'menu' | null>(null), close = () => setOpen(null);
  const [releasing, setReleasing] = useState<TheatreCard | null>(null), [tab, setTab] = useState<(typeof TABS)[number][0]>('stage'), [person, setPerson] = useState<{ p: Profile; role: TheatreRole } | null>(null);
  const { data: updates } = useScreenQuery({ queryKey: ['updates', t.id, me], queryFn: () => api.updates(t.id), enabled: t.canWatch });
  const star = starOf(t), what = t.partOf ? 'club' : 'theatre';
  const running = t.challenges.filter((c) => c.state === 'open' && !(star?.kind === 'challenge' && star.challenge.id === c.id)), others = t.challenges.filter((c) => c.state !== 'open');
  const stages = DISCIPLINES.filter((d) => t.works.some((w) => w.discipline === d)), shown = t.works.filter((w) => !stage || w.discipline === stage);
  const invited = !t.needsInvite || !!code, canJoin = !t.role && invited && (!t.partOf || t.partOf.joined || !t.partOf.needsInvite);
  const join = () => gate(async () => { if (await act(async () => { await api.joinTheatre(t.id, code); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: !!code }); });
  const pick = t.canManage ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} icon={Star} label={w.picked ? 'Unpick' : 'Pick'} accessibilityLabel={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onPress={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer picked.' : `Picked. ${w.owner.displayName} is told.`)} style={{ marginTop: 6 }} /> : undefined;
  const top = star?.kind === 'work' ? star.work.thumbUrl : null, wide = (w: WorkCard) => w.width / (w.height || 1);
  // The widest picture, because the space is wide. Not the star's own, which is just below, and no words, which read badly when cropped.
  const first = t.works.filter((w) => w.thumbUrl && w.thumbUrl !== top && w.discipline !== 'Literature and poetry').sort((a, b) => wide(b) - wide(a))[0]?.thumbUrl ?? t.covers[0];
  return (
    <>
      {first && <Picture uri={first} top style={{ height: 190, marginHorizontal: -16, marginTop: -20 }} />}
      {t.hidden && <View style={{ marginTop: 16 }}><Notice>KALA has hidden this theatre. Only its directors and KALA moderators can see it.</Notice></View>}
      <View style={{ paddingTop: first ? 18 : 0, paddingBottom: 14, gap: 4 }}>
        {t.partOf && <T color={C.muted}>A club in <Go onPress={() => nav.push('Theatre', { id: t.partOf!.id })}>{t.partOf.name}</Go></T>}
        <Heading size={32}>{t.name}</Heading>
        <Row style={{ gap: 6 }}>{t.visibility === 'members' && <Lock size={15} color={C.muted} />}<T color={C.muted}>{[t.partOf ? t.city : place(t), plural(t.memberCount, 'member')].filter(Boolean).join(', ')}{t.visibility === 'members' && ', members only'}</T></Row>
        {!!t.about && <T size={17} style={{ marginTop: 4 }}>{t.about}</T>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
          {canJoin && <Button label={`Join this ${what}`} onPress={join} style={{ flex: 1 }} />}
          {t.role && <><Button icon={Plus} label="Share here" onPress={() => nav.push('Share', { theatre: t.id })} style={{ flex: 1 }} /><Button look="quiet" icon={QrCode} label="Invite" onPress={() => setOpen('invite')} style={{ flex: 1 }} /></>}
          {!t.role && !canJoin && <T color={C.muted} style={{ flex: 1 }}>{invited ? `To join this club, join ${t.partOf?.name} first.` : 'To join, ask a member for the invite link.'}</T>}
          <IconButton label={`More about this ${what}`} icon={Ellipsis} onPress={() => setOpen('menu')} />
        </View>
        {canJoin && <T size={14} color={C.muted} style={{ marginTop: 6 }}>{t.partOf && !t.partOf.joined && `You’ll join ${t.partOf.name} too. `}Members can see who else belongs{t.visibility === 'public' && ', and so can anyone signed in to KALA'}.</T>}
      </View>
      {!t.canWatch ? <Empty title={`This ${what} is for its members`}>Join to see what’s on its stages.</Empty> : <>
        <Tabs tabs={TABS.filter(([k]) => (k !== 'clubs' || !t.partOf) && (k !== 'people' || t.people.length > 0))} now={tab} onChange={setTab} />
        {tab === 'stage' && <>
          {star?.kind === 'work' ? <View style={{ marginBottom: 32 }}>
            <Pressable accessibilityRole="link" accessibilityLabel={`${star.work.title} by ${star.work.owner.displayName}`} onPress={() => nav.push('Work', { id: star.work.id })}><View style={{ height: 300, borderRadius: 16, overflow: 'hidden' }}><Cover work={star.work} /><View style={{ position: 'absolute', left: 12, top: 12 }}><Pill icon={Star} bg="#f6b022">Now on stage</Pill></View></View>
              <T size={20} w={600} style={{ marginTop: 10 }}>{star.work.title}</T><T color={C.muted}>{star.work.owner.displayName}</T></Pressable>
            {t.canManage && <Row style={{ marginTop: 8 }}><Button look="quiet" label="Change" onPress={() => setOpen('star')} /></Row>}
          </View> : star && <View style={{ marginBottom: 32, gap: 10 }}><ChallengePanel c={star.challenge} inside />{t.canManage && <Row><Button look="quiet" label="Change" onPress={() => setOpen('star')} /></Row>}</View>}
          {running.length > 0 && <View style={{ gap: 16, marginBottom: 32 }}>{running.map((c) => <ChallengePanel key={c.id} c={c} inside />)}</View>}
          <Section title="Audience’s choice" show={t.works.length > 3 ? t.loved.length : 0}><Rail width={210}>{t.loved.map((w) => <WorkTile key={w.id} work={w} height={210} />)}</Rail></Section>
          <Section title="All works" show={1}>
            {stages.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 18 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>{['', ...stages].map((d) => <Chip key={d} label={d || 'All'} on={stage === d} onPress={() => setStage(d)} />)}</ScrollView>}
            {shown.length ? <Wall key={stage} works={shown} below={pick} /> : <Empty title={stage ? 'Nothing here yet' : 'The stage is empty'}>{t.role ? 'Share something, or invite the people whose work you’d like to see here.' : 'Come back soon.'}</Empty>}
          </Section>
          {t.canManage && <Row style={{ marginBottom: 32 }}><Button look="quiet" icon={Plus} label="New challenge" onPress={() => setOpen('challenge')} /></Row>}
          <Section title="Other challenges" show={others.length}><ChallengeRows cs={others} inside /></Section>
        </>}
        {tab === 'notices' && <>
          {t.canManage && <Button wide icon={Plus} label="Post a notice" onPress={() => setOpen('news')} style={{ marginBottom: 20 }} />}
          {updates?.length ? <Updates updates={updates} inside /> : <Empty title="No notices yet">{t.canManage ? 'Tell your members about the next meeting, show or idea. It appears on their homepage too.' : 'Meetings, shows and other news will be here.'}</Empty>}
        </>}
        {tab === 'clubs' && <>
          {t.role && <Button wide icon={Plus} label="Start a club" onPress={() => setOpen('club')} style={{ marginBottom: 12 }} />}
          {t.clubs.length ? t.clubs.map((c) => <TheatreRow key={c.id} t={c} more={t.canManage ? <IconButton label={`Take ${c.name} off this page`} icon={X} color={C.muted} onPress={() => setReleasing(c)} /> : undefined} />) : <Empty title="No clubs yet">Dance, film, poetry: smaller groups with a stage of their own. Any member can start one.</Empty>}
        </>}
        {tab === 'people' && t.people.map(({ person: p, role }) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
            <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: p.username })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}><Avatar person={p} size={54} /><View style={{ flex: 1 }}><T size={17} w={600} numberOfLines={1}>{p.displayName}</T><T color={C.muted} numberOfLines={1}>{role === 'director' ? 'Director' : p.disciplines.slice(0, 2).join(', ')}</T></View></Pressable>
            {t.canManage && p.id !== me && <IconButton label={`Manage ${p.displayName}`} icon={Ellipsis} onPress={() => setPerson({ p, role })} />}
          </View>))}
      </>}
      {open === 'menu' && <Menu title={t.name} onClose={close} items={[
        ...(t.canManage ? [{ label: `Edit ${what}`, icon: Pencil, onPress: () => setOpen('edit') }] : []),
        ...(t.role ? [{ label: 'Leave', icon: LogOut, onPress: () => setOpen('leave') }] : []),
        ...(t.role !== 'director' ? [{ label: `Report ${what}`, icon: Flag, onPress: () => gate(() => setOpen('report')) }] : []),
        ...(t.canManage ? [{ label: `Close ${what}`, icon: Trash2, danger: true, onPress: () => setOpen('delete') }] : []),
      ]} />}
      {person && <Menu title={person.p.displayName} onClose={() => setPerson(null)} items={[
        { label: person.role === 'director' ? 'Make a member' : 'Make a director', icon: Star, onPress: () => act(() => api.setTheatreRole(t.id, person.p.id, person.role === 'director' ? 'member' : 'director'), person.role === 'director' ? `${person.p.displayName} is a member now.` : `${person.p.displayName} is a director now.`) },
        ...(person.role === 'member' ? [{ label: 'Remove', icon: Trash2, danger: true, onPress: () => act(() => api.setTheatreRole(t.id, person.p.id, 'removed'), `${person.p.displayName} is no longer a member.`) }] : []),
      ]} />}
      {open === 'challenge' && <Sheet title="New challenge" onClose={close}><ChallengeForm theatre={t} submit="Create challenge" onSubmit={async (f) => { const id = await act(() => api.createChallenge(f, t.id)); if (id) { close(); nav.push('Challenge', { id }); } }} /></Sheet>}
      {open === 'news' && <PostUpdate kind="update" theatre={t} onClose={close} />}
      {open === 'invite' && <Invite theatre={t} onClose={close} />}
      {open === 'star' && <ChooseStar t={t} onClose={close} />}
      {open === 'club' && <Sheet title={`Start a club in ${t.name}`} onClose={close}><TheatreForm home={t} submit="Start club" onSubmit={async (f) => { const id = await act(() => api.createTheatre(f, t.id), 'Your club is open. You’re its director.'); if (id) { track('theatre_create', { kind: 'club' }); close(); nav.push('Theatre', { id }); } }} /></Sheet>}
      {releasing && <Confirm title={`Take ${releasing.name} off this page?`} action="Take it off" onClose={() => setReleasing(null)} onYes={() => { const c = releasing; setReleasing(null); act(() => api.releaseClub(c.id), `${c.name} is a theatre of its own now.`); }}>It carries on as a theatre of its own, with the same people and works. Only a new club can be added here, so it can’t be put back.</Confirm>}
      {open === 'edit' && <Sheet title={`Edit ${what}`} onClose={close}><TheatreForm initial={t} club={!!t.partOf} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateTheatre(t.id, f); return true; }, 'Saved.')) close(); }} /></Sheet>}
      {open === 'report' && <ReportSheet type="theatre" id={t.id} what={t.name} onClose={close} />}
      {open === 'leave' && <Confirm title={`Leave ${t.name}?`} action="Leave" onClose={close} onYes={() => { close(); act(() => api.leaveTheatre(t.id), 'You’ve left.'); }}>Work you shared here stays here. To take it away, delete it first.{t.clubs.length > 0 && ' You stay in the clubs you’ve joined here until you leave them too.'}{t.needsInvite && ' You’ll need an invite link to come back.'}</Confirm>}
      {open === 'delete' && <Confirm title={`Close this ${what} for good?`} action="Close it" onClose={close} onYes={() => { close(); act(async () => { await api.deleteTheatre(t.id); nav.goBack(); }, 'Closed.'); }}>Its challenges are deleted with it. Public works stay on KALA, and members-only works become visible to their owner alone.{t.clubs.length > 0 && ' Its clubs carry on as theatres of their own.'} This can’t be undone.</Confirm>}
    </>
  );
}

function ChooseStar({ t, onClose }: { t: TheatreDetail; onClose: () => void }) {
  const { act } = useAct(), open = t.challenges.filter((c) => c.state === 'open');
  const choose = async (star: TheatreDetail['star']) => { if (await act(async () => { await api.setStar(t.id, star); return true; }, star ? 'Now on stage.' : 'KALA chooses from now on.')) onClose(); };
  const edge = (kind: 'work' | 'challenge', id: string) => ({ borderWidth: 3, borderColor: t.star?.kind === kind && t.star.id === id ? C.ink : 'transparent' });
  return (
    <Sheet title="Who’s on stage now?" onClose={onClose}>
      <T color={C.muted}>One work or one running challenge stands at the top of the page. When you choose a work, its maker is told.</T>
      {open.map((c) => <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: t.star?.id === c.id }} onPress={() => choose({ kind: 'challenge', id: c.id })} style={[{ borderRadius: 12, backgroundColor: C.terracotta, paddingHorizontal: 14, paddingVertical: 11 }, edge('challenge', c.id)]}><T w={600}>{c.title}</T></Pressable>)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{t.works.map((w) => <View key={w.id} style={{ width: '33.33%', padding: 4 }}><Pressable accessibilityRole="button" accessibilityState={{ selected: t.star?.id === w.id }} accessibilityLabel={`${w.title} by ${w.owner.displayName}`} onPress={() => choose({ kind: 'work', id: w.id })} style={[{ aspectRatio: 1, borderRadius: 6, overflow: 'hidden' }, edge('work', w.id)]}><Cover work={w} mini /></Pressable></View>)}</View>
      {t.star && <Button look="quiet" wide label="Let KALA choose" onPress={() => choose(null)} />}
    </Sheet>
  );
}
