import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Pencil, Plus, Star, Trash2, UserPlus } from 'lucide-react-native';
import type { ChallengeCard, ChallengeDetail, WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, timing, useAct, useGate, useScreenQuery, useSession, useShare } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { ChallengePanel, ChallengeRows, Wall } from '../components/cards';
import { ChallengeForm } from '../components/dialogs';
import { Go, Heading, T } from '../components/text';
import { Button, Confirm, Empty, IconButton, Load, Page, Row, Section, Sheet, Title } from '../components/ui';

export function Challenges() {
  const { data: me } = useSession(), { act } = useAct(), nav = useNav(), [creating, setCreating] = useState(false);
  const q = useScreenQuery({ queryKey: ['challenges', me?.id], queryFn: () => api.challenges() });
  return (
    <Page>
      <Title sub="One idea, and everyone’s own answer to it. Make something, or come to look and collect what stays with you.">Challenges</Title>
      {me?.isAdmin && <Row style={{ marginBottom: 24 }}><Button icon={Plus} label="New challenge" onPress={() => setCreating(true)} /></Row>}
      <Load q={q}>{(cs) => {
        const of = (s: ChallengeCard['state']) => cs.filter((c) => c.state === s), open = of('open');
        return <>
          <View style={{ gap: 18, marginBottom: 40 }}>{open.length ? open.map((c) => <ChallengePanel key={c.id} c={c} />) : <Empty title="The next challenge is on its way">Come back soon, or look through the past ones.</Empty>}</View>
          <Section title="Planned, only the people running them see these" show={of('planned').length}><ChallengeRows cs={of('planned')} /></Section>
          <Section title="Past challenges" show={of('ended').length}><ChallengeRows cs={of('ended')} /></Section>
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
  const { act } = useAct(), gate = useGate(), nav = useNav(), share = useShare(), [open, setOpen] = useState<'edit' | 'delete' | null>(null), close = () => setOpen(null);
  const picks = c.works.filter((w) => w.picked), rest = c.works.filter((w) => !w.picked), running = c.state === 'open';
  const pick = c.canManage ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} icon={Star} label={w.picked ? 'Unpick' : 'Pick'} accessibilityLabel={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onPress={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer a pick.' : `Picked. ${w.owner.displayName} is told.`)} style={{ marginTop: 6 }} /> : undefined;
  return (
    <>
      <View style={{ borderRadius: 16, backgroundColor: C.terracotta, padding: 22, marginBottom: 32 }}>
        <T w={500}>Challenge{c.theatre && <> at <Go color={C.ink} onPress={() => nav.push('Theatre', { id: c.theatre!.id })}>{c.theatre.name}</Go></>}, {timing(c)}</T>
        <Heading size={38} style={{ marginTop: 10 }}>{c.title}</Heading>
        {!!c.brief && <T size={18} style={{ marginTop: 12 }}>{c.brief}</T>}
        {c.disciplines.length > 0 && <T style={{ marginTop: 10 }}>For {c.disciplines.join(', ').toLowerCase()}.</T>}
        <Row style={{ marginTop: 20 }}>
          {running && (!c.canEnter && c.theatre ? <Button look="ink" label="Join the theatre to take part" onPress={() => nav.push('Theatre', { id: c.theatre!.id })} /> : <Button look="ink" label={c.entered ? 'Add another' : 'Take part'} onPress={() => gate(() => nav.push('Share', { challenge: c.id }))} />)}
          {c.state !== 'planned' && <Button look="quiet" icon={UserPlus} label={running ? 'Invite a friend' : 'Share'} onPress={() => share('challenge', `/challenges/${c.id}`, c.title)} style={{ borderColor: C.surface }} />}
          {c.canManage && <><IconButton label="Edit challenge" icon={Pencil} onPress={() => setOpen('edit')} /><IconButton label="Delete challenge" icon={Trash2} onPress={() => setOpen('delete')} /></>}
        </Row>
      </View>
      <Section title={`Picked by ${c.theatre?.name ?? 'KALA'}`} show={picks.length}><Wall works={picks} below={pick} /></Section>
      <Section title={picks.length ? 'Everyone else’s answers' : plural(c.entryCount, 'answer so far', 'answers so far')} show={rest.length}><Wall works={rest} below={pick} /></Section>
      {!c.works.length && <Empty title={running ? 'Be the first to answer' : 'Nothing here yet'}>{running && 'A photo, a sketch, a tune, a few lines. It doesn’t have to be finished.'}</Empty>}
      {open === 'edit' && <Sheet title="Edit challenge" onClose={close}><ChallengeForm initial={c} theatre={c.theatre} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateChallenge(c.id, f); return true; }, 'Saved.')) close(); }} /></Sheet>}
      {open === 'delete' && <Confirm title="Delete this challenge?" action="Delete" onClose={close} onYes={() => { close(); act(async () => { await api.deleteChallenge(c.id); nav.goBack(); }, 'Deleted.'); }}>The works people made for it stay on KALA, but they’re no longer gathered here. This can’t be undone.</Confirm>}
    </>
  );
}
