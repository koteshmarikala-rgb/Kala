import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Flag, Lock, Pencil, Plus, QrCode, Star, Trash2, X } from 'lucide-react-native';
import { DISCIPLINES, type TheatreCard, type TheatreDetail, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { starOf } from '@kala/business-logic';
import { api, plural, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { ChallengePanel, ChallengeRows, Cover, place, Rail, TheatreTile, Wall, WorkTile } from '../components/cards';
import { ChallengeForm, ReportSheet, TheatreForm } from '../components/dialogs';
import { Invite } from '../components/Invite';
import { PostUpdate, Updates } from '../components/news';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Chip, Chips, Confirm, Empty, IconButton, Input, Load, Notice, Page, Picture, Row, Section, Sheet, Title } from '../components/ui';

const PALE = 'rgba(255,255,255,0.75)';

export function Theatres() {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), nav = useNav();
  const [creating, setCreating] = useState(false), [find, setFind] = useState('');
  const q = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const grid = (ts: TheatreCard[]) => <View style={{ gap: 18 }}>{ts.map((t) => <TheatreTile key={t.id} t={t} />)}</View>;
  return (
    <Page>
      <Title sub="A university, a company, a city, a group of friends. Each theatre has its own people, stages and challenges.">Theatres</Title>
      <Row style={{ marginBottom: 28 }}><Button icon={Plus} label="Open a theatre" onPress={() => gate(() => setCreating(true))} /></Row>
      <Load q={q}>{(all) => {
        const word = find.trim().toLowerCase(), list = all.filter((t) => `${t.name} ${t.partOf?.name ?? ''} ${place(t)}`.toLowerCase().includes(word)), mine = list.filter((t) => t.role), rest = list.filter((t) => !t.role && (!t.partOf || !!word));
        return <>
          {all.length > 6 && <Input accessibilityLabel="Find a theatre" placeholder="Find a theatre by name or city" value={find} onChangeText={setFind} style={{ marginBottom: 24 }} />}
          <Section title="Yours" show={mine.length}>{grid(mine)}</Section><Section title={mine.length ? 'More theatres' : 'Find yours'} show={rest.length}>{grid(rest)}</Section>
          {!list.length && <Empty title={all.length ? 'No theatre matches that' : 'No theatres yet'}>Open the first one for your university, your workplace or your friends.</Empty>}
        </>;
      }}</Load>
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
  const [stage, setStage] = useState(''), [open, setOpen] = useState<'edit' | 'delete' | 'leave' | 'report' | 'challenge' | 'news' | 'invite' | 'star' | 'club' | null>(null), close = () => setOpen(null);
  const [releasing, setReleasing] = useState<TheatreCard | null>(null), [everything, setEverything] = useState(false);
  const { data: updates } = useScreenQuery({ queryKey: ['updates', t.id, me], queryFn: () => api.updates(t.id), enabled: t.canWatch });
  const star = starOf(t), what = t.partOf ? 'club' : 'theatre';
  const running = t.challenges.filter((c) => c.state === 'open' && !(star?.kind === 'challenge' && star.challenge.id === c.id)), others = t.challenges.filter((c) => c.state !== 'open');
  const stages = DISCIPLINES.filter((d) => t.works.some((w) => w.discipline === d)), shown = t.works.filter((w) => !stage || w.discipline === stage);
  const invited = !t.needsInvite || !!code, canJoin = !t.role && invited && (!t.partOf || t.partOf.joined || !t.partOf.needsInvite);
  const join = () => gate(async () => { if (await act(async () => { await api.joinTheatre(t.id, code); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: !!code }); });
  const pick = t.canManage ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} icon={Star} label={w.picked ? 'Unpick' : 'Pick'} accessibilityLabel={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onPress={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer picked.' : `Picked. ${w.owner.displayName} is told.`)} style={{ marginTop: 6 }} /> : undefined;
  return (
    <>
      {t.hidden && <Notice>KALA has hidden this theatre. Only its directors and KALA moderators can see it.</Notice>}
      <View style={{ borderRadius: 16, backgroundColor: C.ink, padding: 22, marginBottom: 36 }}>
        {t.partOf && <T color={C.marigold} style={{ marginBottom: 4 }}>A club in <Go color={C.marigold} onPress={() => nav.push('Theatre', { id: t.partOf!.id })}>{t.partOf.name}</Go></T>}
        {!!(t.partOf ? t.city : place(t)) && <T color={PALE}>{t.partOf ? t.city : place(t)}</T>}{t.visibility === 'members' && <Row style={{ gap: 6 }}><Lock size={14} color={PALE} /><T color={PALE}>Members only</T></Row>}
        <Heading size={36} color="#fff" style={{ marginTop: 6 }}>{t.name}</Heading>
        {!!t.about && <T size={18} color="rgba(255,255,255,0.88)" style={{ marginTop: 12 }}>{t.about}</T>}
        <T color={C.marigold} style={{ marginTop: 12 }}>{plural(t.memberCount, 'member')}</T>
        <Row style={{ marginTop: 18 }}>
          {canJoin && <Button look="gold" label={`Join this ${what}`} onPress={join} />}
          {t.role && <Button look="gold" label="Go on stage" onPress={() => nav.push('Share', { theatre: t.id })} />}
          {t.role && <Button look="dark" icon={QrCode} label="Invite people" onPress={() => setOpen('invite')} />}
          {t.role && <Button look="bare" color="#fff" label="Leave" onPress={() => setOpen('leave')} />}
          {t.canManage && <><IconButton label={`Edit ${what}`} icon={Pencil} color="#fff" onPress={() => setOpen('edit')} /><IconButton label={`Close ${what}`} icon={Trash2} color="#fff" onPress={() => setOpen('delete')} /></>}
          {t.role !== 'director' && <IconButton label={`Report ${what}`} icon={Flag} color="#fff" onPress={() => gate(() => setOpen('report'))} />}
        </Row>
        {canJoin && <T size={15} color={PALE} style={{ marginTop: 14 }}>Come to perform or to watch. {t.partOf && !t.partOf.joined && `You’ll join ${t.partOf.name} too. `}Members can see who else belongs{t.visibility === 'public' && ', and so can anyone signed in to KALA'}. You can leave at any time.</T>}
        {!t.role && !canJoin && <T size={15} color={PALE} style={{ marginTop: 14 }}>{invited ? `To join this club, join ${t.partOf?.name} first.` : 'To join, ask a member for the invite link.'}</T>}
        {t.canWatch && star && <View style={{ marginTop: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, marginBottom: 6 }}><Star size={17} color={C.marigold} fill={C.marigold} /><Heading size={17} color="#fff" style={{ flex: 1 }}>Now on stage</Heading>{t.canManage && <Button look="bare" color="#fff" label="Change" onPress={() => setOpen('star')} style={{ marginRight: -14 }} />}</View>
          {star.kind === 'work' ? <>
            <Pressable accessibilityRole="link" accessibilityLabel={`${star.work.title} by ${star.work.owner.displayName}`} onPress={() => nav.push('Work', { id: star.work.id })} style={{ height: 270, borderRadius: 4, overflow: 'hidden' }}><Cover work={star.work} /></Pressable>
            <T size={19} w={600} color="#fff" style={{ marginTop: 10 }}>{star.work.title}</T>
            <T color={PALE}><T color={PALE} onPress={() => nav.push('Profile', { username: star.work.owner.username })}>{star.work.owner.displayName}</T>, {star.work.discipline.toLowerCase()}</T>
          </> : <ChallengePanel c={star.challenge} inside />}
        </View>}
      </View>
      {!t.canWatch ? <Empty title={`This ${what} is for its members`}>Join to see what’s on its stages.</Empty> : <>
        {(running.length > 0 || t.canManage) && <View style={{ gap: 18, marginBottom: 40 }}>{running.map((c) => <ChallengePanel key={c.id} c={c} inside />)}{t.canManage && <Row><Button look="quiet" icon={Plus} label="New challenge" onPress={() => setOpen('challenge')} /></Row>}</View>}
        <Section title="Notice board" show={updates?.length || t.canManage ? 1 : 0}>
          {updates?.length ? <View style={{ borderRadius: 16, backgroundColor: C.surface, padding: 18 }}><Updates updates={everything ? updates : updates.slice(0, 3)} inside />{updates.length > 3 && !everything && <Go color={C.ink} onPress={() => setEverything(true)} style={{ paddingTop: 14, paddingBottom: 4 }}>Older notices</Go>}</View> : <T size={17} color={C.muted}>Tell your members about the next meeting, show or idea. It appears on their homepage too.</T>}
          {t.canManage && <Row style={{ marginTop: 14 }}><Button look="quiet" icon={Plus} label="Post a notice" onPress={() => setOpen('news')} /></Row>}
        </Section>
        <Section title="Clubs" show={!t.partOf && (t.clubs.length > 0 || t.role) ? 1 : 0}>
          {t.clubs.length ? <View style={{ gap: 12 }}>{t.clubs.map((c) => <ClubRow key={c.id} c={c} onRelease={t.canManage ? () => setReleasing(c) : undefined} />)}</View> : <T size={17} color={C.muted}>Dance, film, poetry: smaller groups with a stage of their own. Any member can start one.</T>}
          {t.role && <Row style={{ marginTop: 14 }}><Button look="quiet" icon={Plus} label="Start a club" onPress={() => setOpen('club')} /></Row>}
        </Section>
        <Section title="Audience’s choice" show={t.works.length > 3 ? t.loved.length : 0}>
          <T size={17} color={C.muted} style={{ marginTop: -10, marginBottom: 14 }}>What people here appreciated most this week.</T>
          <Rail width={230}>{t.loved.map((w) => <WorkTile key={w.id} work={w} height={230} />)}</Rail>
        </Section>
        <Section title="On stage" show={1}>
          {stages.length > 1 && <View style={{ marginBottom: 20 }}><Chips>{['', ...stages].map((d) => <Chip key={d} label={d || 'Every stage'} on={stage === d} onPress={() => setStage(d)} />)}</Chips></View>}
          {shown.length ? <Wall key={stage} works={shown} below={pick} /> : <Empty title={stage ? 'Nothing on this stage yet' : 'The stage is empty'} action={t.role ? <Button label="Go on stage" onPress={() => nav.push('Share', { theatre: t.id })} /> : undefined}>{t.role ? 'Share something, or invite the people whose work you’d like to see here.' : 'Come back soon.'}</Empty>}
        </Section>
        <Section title="Other challenges" show={others.length}><ChallengeRows cs={others} inside /></Section>
        <Section title="Members" show={t.people.length}>{t.people.map(({ person: p, role }) => (
          <View key={p.id} style={{ borderBottomWidth: 1, borderColor: C.line, paddingVertical: 10 }}>
            <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: p.username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar person={p} size={44} /><View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{p.displayName}</T><T color={C.muted} numberOfLines={1}>{role === 'director' ? 'Director' : p.disciplines.slice(0, 2).join(', ')}</T></View></Pressable>
            {t.canManage && p.id !== me && <Row style={{ paddingLeft: 56, columnGap: 18 }}>
              <Go size={15} color={C.muted} style={{ paddingVertical: 8 }} onPress={() => act(() => api.setTheatreRole(t.id, p.id, role === 'director' ? 'member' : 'director'), role === 'director' ? `${p.displayName} is a member now.` : `${p.displayName} is a director now.`)}>{role === 'director' ? 'Make a member' : 'Make a director'}</Go>
              {role === 'member' && <Go size={15} color={C.muted} style={{ paddingVertical: 8 }} onPress={() => act(() => api.setTheatreRole(t.id, p.id, 'removed'), `${p.displayName} is no longer a member.`)}>Remove</Go>}
            </Row>}
          </View>))}</Section>
      </>}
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

function ClubRow({ c, onRelease }: { c: TheatreCard; onRelease?: () => void }) {
  const nav = useNav();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 16, backgroundColor: C.surface }}>
      <Pressable accessibilityRole="link" onPress={() => nav.push('Theatre', { id: c.id })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 }}>
        {c.covers[0] ? <Picture uri={c.covers[0]} style={{ width: 72, height: 72, borderRadius: 12 }} /> : <View style={{ width: 72, height: 72, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink }}><T size={28} w={600} color={C.marigold} maxFontSizeMultiplier={1}>{[...c.name][0]}</T></View>}
        <View style={{ flex: 1 }}><T size={18} w={600}>{c.name}</T>{!!c.about && <T color={C.muted} numberOfLines={1}>{c.about}</T>}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{c.visibility === 'members' && <Lock size={13} color={C.green} />}<T size={15} color={C.green}>{c.role === 'director' ? 'You’re a director' : c.role ? 'You’re a member' : plural(c.memberCount, 'member')}</T></View></View>
      </Pressable>
      {onRelease && <IconButton label={`Take ${c.name} off this page`} icon={X} color={C.muted} onPress={onRelease} />}
    </View>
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
