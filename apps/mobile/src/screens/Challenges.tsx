import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Ellipsis, Lightbulb, Pencil, Plus, Share2, Star, Trash2, Trophy } from 'lucide-react-native';
import type { ChallengeCard, ChallengeDetail, WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { credit } from '@kala/business-logic';
import { api, closes, plural, timing, useAct, useGate, useScreenQuery, useSession, useShare } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { ChallengePanel, ChallengeRows, Chosen, Rail, VoteButton, Wall, Ways, WinnerTile, WorkLink } from '../components/cards';
import { ChallengeForm } from '../components/dialogs';
import { Go, Heading, T } from '../components/text';
import { Button, Confirm, Empty, IconButton, Load, Menu, Page, Row, Section, Sheet, Tip, Title } from '../components/ui';

export function Challenges() {
  const { data: me } = useSession(), { act } = useAct(), nav = useNav(), [creating, setCreating] = useState(false);
  const q = useScreenQuery({ queryKey: ['challenges', me?.id], queryFn: () => api.challenges() });
  const { data: winners } = useScreenQuery({ queryKey: ['winners', me?.id], queryFn: () => api.winners() });
  return (
    <Page>
      <Title tip="One idea, and everyone’s own answer to it. Take part with a photo, a sketch, a tune or a few lines.">Challenges</Title>
      {me?.isAdmin && <Row style={{ marginBottom: 24 }}><Button icon={Plus} label="New challenge" onPress={() => setCreating(true)} /></Row>}
      <Load q={q}>{(cs) => {
        const of = (s: ChallengeCard['state']) => cs.filter((c) => c.state === s), open = of('open');
        // Without a chosen one, KALA's own come first, then whichever ends soonest.
        const week = open.find((c) => c.featured) ?? open.find((c) => !c.theatre) ?? open[0], others = open.filter((c) => c !== week), voting = of('ended').filter((c) => c.voting && c.entryCount > 0), past = of('ended').filter((c) => !voting.includes(c));
        return <>
          <View style={{ marginBottom: 36 }}>{week ? <ChallengePanel c={week} /> : <Empty title="The next challenge is on its way" />}</View>
          <Section title="Last chance to vote" show={voting.length}><ChallengeRows cs={voting} /></Section>
          <Section title="More to join" show={others.length}><ChallengeRows cs={others} /></Section>
          <Section title="Winners" show={winners?.length ?? 0}><Rail width={210}>{(winners ?? []).map((w) => <WinnerTile key={w.work.id} w={w} />)}</Rail></Section>
          <Section title="Planned, hidden from others" show={of('planned').length}><ChallengeRows cs={of('planned')} /></Section>
          <Section title="Past challenges" show={past.length}><ChallengeRows cs={past} /></Section>
        </>;
      }}</Load>
      {creating && <Sheet title="New challenge" onClose={() => setCreating(false)}><ChallengeForm submit="Create challenge" onSubmit={async (f) => { const id = await act(() => api.createChallenge(f)); if (id) { setCreating(false); nav.push('Challenge', { id }); } }} /></Sheet>}
    </Page>
  );
}

export function Challenge({ route: { params: { id } } }: Props<'Challenge'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['challenge', id, me?.id], queryFn: () => api.challenge(id) }), state = q.data?.state;
  useEffect(() => { if (state) track('challenge_view', { state }); }, [id, state]);
  return <Page><Load q={q}>{(c) => <Detail c={c} />}</Load></Page>;
}
function Detail({ c }: { c: ChallengeDetail }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), share = useShare(), { data: me } = useSession(), [open, setOpen] = useState<'edit' | 'delete' | 'menu' | null>(null), close = () => setOpen(null), [about, setAbout] = useState<WorkCard | null>(null);
  const running = c.state === 'open', votesFor = (w: WorkCard) => c.audience.find((a) => a.workId === w.id)?.votes ?? null;
  const chosen = c.works.filter((w) => w.picked || votesFor(w) !== null).sort((a, b) => (votesFor(b) ?? 0) - (votesFor(a) ?? 0)), rest = c.works.filter((w) => !chosen.includes(w));
  const below = (w: WorkCard) => <View style={{ gap: 8 }}>
    {votesFor(w) !== null && <Chosen picked={false} votes={votesFor(w)} />}
    <VoteButton c={c} work={w} style={{ marginTop: 8 }} />
    {c.canManage && <Button look="soft" icon={Star} label={w.picked ? 'Picked' : 'Choose'} accessibilityLabel={`Choose ${w.title}`} onPress={() => setAbout(w)} style={{ marginTop: 8 }} />}
  </View>;
  return (
    <>
      <View style={{ gap: 8, marginBottom: 28 }}>
        <T w={500} color={C.main}>{c.featured ? 'Challenge of the week' : 'Challenge'}{c.theatre && <> at <Go color={C.main} onPress={() => nav.push('Theatre', { id: c.theatre!.id })}>{c.theatre.name}</Go></>}, {timing(c)}</T>
        <Heading size={27}>{c.title}</Heading>
        {!!c.brief && <T size={18}>{c.brief}</T>}
        <View style={{ marginTop: 4 }}><Ways c={c} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
          {running && (!c.canEnter && c.theatre ? <Button label="Join the theatre to take part" onPress={() => nav.push('Theatre', { id: c.theatre!.id })} style={{ flex: 1 }} /> : <Button label={c.entered ? 'Add another' : 'Take part'} onPress={() => gate(() => nav.push('Share', { challenge: c.id }))} style={{ flex: 1 }} />)}
          {c.state !== 'planned' && <Button look="quiet" icon={Share2} label={running ? 'Invite' : 'Share'} onPress={() => share('challenge', `/challenges/${c.id}`, c.title)} style={{ flex: 1 }} />}
          {(c.canManage || me?.isAdmin) && <IconButton label="More about this challenge" icon={Ellipsis} onPress={() => setOpen('menu')} />}
        </View>
      </View>
      {c.voting && c.works.length > 0 && <View style={{ borderRadius: 14, backgroundColor: C.soft, padding: 16, gap: 4, marginBottom: 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><T size={18} w={600} style={{ flexShrink: 1 }}>{c.canEnter ? c.myVote ? 'You’ve voted' : 'Vote for your favourite' : 'Join the theatre to vote'}</T><Tip title="How voting works">Everyone has one vote, and it can move until voting closes. The result stays secret until then.</Tip></View>
        <T color={C.muted}>Closes {closes(c)}{c.voterCount > 0 && `, ${plural(c.voterCount, 'vote')}`}</T></View>}
      {c.example && running && <View style={{ marginBottom: 32 }}><WorkLink work={c.example} over="For example" under={`by ${credit(c.example)}`} /></View>}
      <Section title={c.state === 'ended' && !c.voting ? 'Winners' : `Picked by ${c.theatre?.name ?? 'KALA'}`} show={chosen.length}><Wall works={chosen} below={below} /></Section>
      <Section title={chosen.length ? 'Everyone else’s answers' : plural(c.entryCount, 'answer so far', 'answers so far')} show={rest.length}><Wall works={rest} below={below} /></Section>
      {about && <Menu title={about.title} onClose={() => setAbout(null)} items={[
        { label: about.picked ? 'No longer a pick' : 'Pick this work', icon: Star, onPress: () => act(() => api.setPicked(about.id, !about.picked), about.picked ? 'No longer a pick.' : `Picked. ${about.owner.displayName} is told.`) },
        ...(running ? [{ label: c.example?.id === about.id ? 'Stop using as example' : 'Use as the example', icon: Lightbulb, onPress: () => act(() => api.setExample(c.id, c.example?.id === about.id ? null : about.id), c.example?.id === about.id ? 'No longer the example.' : 'Newcomers see this as the example.') }] : []),
      ]} />}
      {open === 'menu' && <Menu title={c.title} onClose={close} items={[
        ...(me?.isAdmin && (running || c.featured) ? [{ label: c.featured ? 'Stop featuring' : 'Make challenge of the week', icon: Trophy, onPress: () => act(() => api.featureChallenge(c.id, !c.featured), c.featured ? 'No longer the challenge of the week.' : 'It’s the challenge of the week.') }] : []),
        ...(c.canManage ? [{ label: 'Edit challenge', icon: Pencil, onPress: () => setOpen('edit') }, { label: 'Delete challenge', icon: Trash2, danger: true, onPress: () => setOpen('delete') }] : []),
      ]} />}
      {!c.works.length && <Empty title={running ? 'Be the first to answer' : 'Nothing here yet'} tip={running ? 'A photo, a sketch, a tune, a few lines. It doesn’t have to be finished.' : undefined} />}
      {open === 'edit' && <Sheet title="Edit challenge" onClose={close}><ChallengeForm initial={c} theatre={c.theatre} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateChallenge(c.id, f); return true; }, 'Saved.')) close(); }} /></Sheet>}
      {open === 'delete' && <Confirm title="Delete this challenge?" action="Delete" onClose={close} onYes={() => { close(); act(async () => { await api.deleteChallenge(c.id); nav.goBack(); }, 'Deleted.'); }}>The works people made for it stay on KALA, but they’re no longer gathered here. This can’t be undone.</Confirm>}
    </>
  );
}
