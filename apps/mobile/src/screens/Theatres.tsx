import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Flag, Lock, Pencil, Plus, Star, Trash2, UserPlus } from 'lucide-react-native';
import { DISCIPLINES, type TheatreCard, type TheatreDetail, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useGate, useScreenQuery, useSession, useShare } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { ChallengePanel, ChallengeRows, Cover, place, TheatreTile, Wall } from '../components/cards';
import { ChallengeForm, ReportSheet, TheatreForm } from '../components/dialogs';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Chip, Chips, Confirm, Empty, IconButton, Input, Load, Notice, Page, Row, Section, Sheet, Title } from '../components/ui';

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
        const word = find.trim().toLowerCase(), list = all.filter((t) => `${t.name} ${place(t)}`.toLowerCase().includes(word)), mine = list.filter((t) => t.role), rest = list.filter((t) => !t.role);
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
  const { act } = useAct(), gate = useGate(), nav = useNav(), share = useShare();
  const [stage, setStage] = useState(''), [open, setOpen] = useState<'edit' | 'delete' | 'leave' | 'report' | 'challenge' | null>(null), close = () => setOpen(null);
  const running = t.challenges.filter((c) => c.state === 'open'), others = t.challenges.filter((c) => c.state !== 'open');
  const stages = DISCIPLINES.filter((d) => t.works.some((w) => w.discipline === d));
  const centre = t.works.filter((w) => w.picked).slice(0, 3), shown = t.works.filter((w) => !stage || w.discipline === stage), canJoin = !t.role && (!t.needsInvite || !!code);
  const join = () => gate(async () => { if (await act(async () => { await api.joinTheatre(t.id, code); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: !!code }); });
  const pick = t.canManage ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} icon={Star} label={w.picked ? 'Unpick' : 'Pick'} accessibilityLabel={`${w.picked ? 'Take off' : 'Put'} centre stage, ${w.title}`} onPress={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer centre stage.' : `On centre stage. ${w.owner.displayName} is told.`)} style={{ marginTop: 6 }} /> : undefined;
  return (
    <>
      {t.hidden && <Notice>KALA has hidden this theatre. Only its directors and KALA moderators can see it.</Notice>}
      <View style={{ borderRadius: 16, backgroundColor: C.ink, padding: 22, marginBottom: 36 }}>
        <T color={PALE}>{place(t)}</T>{t.visibility === 'members' && <Row style={{ gap: 6 }}><Lock size={14} color={PALE} /><T color={PALE}>Members only</T></Row>}
        <Heading size={36} color="#fff" style={{ marginTop: 6 }}>{t.name}</Heading>
        {!!t.about && <T size={18} color="rgba(255,255,255,0.88)" style={{ marginTop: 12 }}>{t.about}</T>}
        <T color={C.marigold} style={{ marginTop: 12 }}>{plural(t.memberCount, 'member')}</T>
        <Row style={{ marginTop: 18 }}>
          {canJoin && <Button look="gold" label="Join this theatre" onPress={join} />}
          {t.role && <Button look="gold" label="Go on stage" onPress={() => nav.push('Share', { theatre: t.id })} />}
          {t.role && <Button look="dark" icon={UserPlus} label="Invite people" onPress={() => share('theatre', t.needsInvite ? `/theatres/${t.id}/join/${t.inviteCode}` : `/theatres/${t.id}`, t.name)} />}
          {t.role && <Button look="bare" color="#fff" label="Leave" onPress={() => setOpen('leave')} />}
          {t.canManage && <><IconButton label="Edit theatre" icon={Pencil} color="#fff" onPress={() => setOpen('edit')} /><IconButton label="Close theatre" icon={Trash2} color="#fff" onPress={() => setOpen('delete')} /></>}
          {t.role !== 'director' && <IconButton label="Report theatre" icon={Flag} color="#fff" onPress={() => gate(() => setOpen('report'))} />}
        </Row>
        {canJoin && <T size={15} color={PALE} style={{ marginTop: 14 }}>Come to perform or to watch. Members can see who else belongs{t.visibility === 'public' && ', and so can anyone signed in to KALA'}. You can leave at any time.</T>}
        {!t.role && !canJoin && <T size={15} color={PALE} style={{ marginTop: 14 }}>To join, ask a member for the invite link.</T>}
        {centre.length > 0 && <><T size={17} color={PALE} style={{ marginTop: 24, marginBottom: 10 }}>Centre stage</T><View style={{ flexDirection: 'row', gap: 8, height: 200 }}>{centre.map((w) => <Pressable key={w.id} accessibilityRole="link" accessibilityLabel={`${w.title} by ${w.owner.displayName}`} onPress={() => nav.push('Work', { id: w.id })} style={{ flex: 1, borderRadius: 4, overflow: 'hidden' }}><Cover work={w} /></Pressable>)}</View></>}
      </View>
      {!t.canWatch ? <Empty title="This theatre is for its members">Join to see what’s on its stages.</Empty> : <>
        {(running.length > 0 || t.canManage) && <View style={{ gap: 18, marginBottom: 40 }}>{running.map((c) => <ChallengePanel key={c.id} c={c} inside />)}{t.canManage && <Row><Button look="quiet" icon={Plus} label="New challenge" onPress={() => setOpen('challenge')} /></Row>}</View>}
        <Section title="On stage" show={1}>
          {stages.length > 1 && <View style={{ marginBottom: 20 }}><Chips>{['', ...stages].map((d) => <Chip key={d} label={d || 'Every stage'} on={stage === d} onPress={() => setStage(d)} />)}</Chips></View>}
          {shown.length ? <Wall key={stage} works={shown} below={pick} /> : <Empty title="The stage is empty" action={t.role ? <Button label="Go on stage" onPress={() => nav.push('Share', { theatre: t.id })} /> : undefined}>{t.role ? 'Share something, or invite the people whose work you’d like to see here.' : 'Come back soon.'}</Empty>}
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
      {open === 'edit' && <Sheet title="Edit theatre" onClose={close}><TheatreForm initial={t} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateTheatre(t.id, f); return true; }, 'Saved.')) close(); }} /></Sheet>}
      {open === 'report' && <ReportSheet type="theatre" id={t.id} what={t.name} onClose={close} />}
      {open === 'leave' && <Confirm title={`Leave ${t.name}?`} action="Leave" onClose={close} onYes={() => { close(); act(() => api.leaveTheatre(t.id), 'You’ve left.'); }}>Work you shared here stays here. To take it away, delete it first.{t.needsInvite && ' You’ll need an invite link to come back.'}</Confirm>}
      {open === 'delete' && <Confirm title="Close this theatre for good?" action="Close it" onClose={close} onYes={() => { close(); act(async () => { await api.deleteTheatre(t.id); nav.goBack(); }, 'Closed.'); }}>Its challenges are deleted with it. Public works stay on KALA, and members-only works become visible to their owner alone. This can’t be undone.</Confirm>}
    </>
  );
}
