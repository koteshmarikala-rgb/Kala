import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Star, Trash2, UserPlus } from 'lucide-react';
import { type ChallengeCard, type ChallengeDetail, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, timing, useAct, useSession, useShare } from '../lib/api';
import { ChallengePanel, ChallengeRows, Wall } from '../components/cards';
import { ChallengeForm } from '../components/dialogs';
import { Button, ButtonLink, Confirm, Dialog, Empty, IconButton, Load, Page, Title } from '../components/ui';
import { Section } from './Home';

export function Challenges() {
  const { data: me } = useSession(), { act } = useAct(), navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['challenges', me?.id], queryFn: () => api.challenges() });
  return (
    <Page>
      <div className="flex flex-wrap items-start justify-between gap-x-6">
        <Title sub="One idea, and everyone’s own answer to it. Make something, or come to look and collect what stays with you.">Challenges</Title>
        {me?.isAdmin && <Button className="mb-7" onClick={() => setCreating(true)}><Plus size={19} />New challenge</Button>}
      </div>
      <Load q={q}>{(cs) => {
        const of = (s: ChallengeCard['state']) => cs.filter((c) => c.state === s), open = of('open');
        return <>
          <div className="mb-14 space-y-6">{open.map((c) => <ChallengePanel key={c.id} c={c} />)}</div>
          {!open.length && <div className="mb-14"><Empty title="The next challenge is on its way">{me?.isAdmin ? 'Start one with New challenge. It appears here and on everyone’s Home from its first day.' : 'Come back soon, or look through the past ones.'}</Empty></div>}
          <Section title="Planned, only the people running them see these" show={of('planned').length}><ChallengeRows cs={of('planned')} /></Section>
          <Section title="Past challenges" show={of('ended').length}><ChallengeRows cs={of('ended')} /></Section>
        </>;
      }}</Load>
      {creating && <Dialog title="New challenge" onClose={() => setCreating(false)}><ChallengeForm submit="Create challenge" onSubmit={async (f) => { const id = await act(() => api.createChallenge(f)); if (id) navigate(`/challenges/${id}`); }} /></Dialog>}
    </Page>
  );
}

export function ChallengePage() {
  const { id = '' } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['challenge', id, me?.id], queryFn: () => api.challenge(id) });
  const state = q.data?.state;
  useEffect(() => { if (state) track('challenge_view', { state }); }, [id, state]);
  return <Page><Load q={q}>{(c) => <Detail key={c.id} c={c} admin={c.canManage} />}</Load></Page>;
}

function Detail({ c, admin }: { c: ChallengeDetail; admin: boolean }) {
  const { act } = useAct(), navigate = useNavigate(), share = useShare();
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const picks = c.works.filter((w) => w.picked), rest = c.works.filter((w) => !w.picked), running = c.state === 'open';
  const pick = admin ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} className="mt-2" aria-label={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onClick={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer a pick.' : `Picked. ${w.owner.displayName} is told.`)}><Star size={18} />{w.picked ? 'Remove from picks' : 'Pick'}</Button> : undefined;
  return (
    <>
      <header className="mb-10 rounded-2xl bg-terracotta p-6 sm:p-10">
        <p className="font-medium"><Link to="/challenges" className="underline underline-offset-4">Challenge</Link>{c.theatre && <> at <Link to={`/theatres/${c.theatre.id}`} className="underline underline-offset-4">{c.theatre.name}</Link></>}, {timing(c)}</p>
        <h1 className="mt-3 max-w-3xl text-[38px] leading-[1.04] font-semibold break-words sm:text-[56px]">{c.title}</h1>
        {c.brief && <p className="mt-4 max-w-2xl text-xl break-words whitespace-pre-line">{c.brief}</p>}
        {c.disciplines.length > 0 && <p className="mt-3 text-lg">For {c.disciplines.join(', ').toLowerCase()}.</p>}
        <div className="mt-7 flex flex-wrap items-center gap-2">
          {running && !c.canEnter && c.theatre ? <ButtonLink to={`/theatres/${c.theatre.id}`} className="!bg-ink !text-canvas hover:!bg-black">Join the theatre to take part</ButtonLink> : running && <ButtonLink to={`/upload/challenge/${c.id}`} className="!bg-ink !text-canvas hover:!bg-black">{c.entered ? 'Add another' : 'Take part'}</ButtonLink>}
          {c.state !== 'planned' && <Button look="quiet" className="!border-transparent" onClick={() => share('challenge', `/challenges/${c.id}`, c.title)}><UserPlus size={18} />{running ? 'Invite a friend' : 'Share'}</Button>}
          {admin && <><IconButton label="Edit challenge" onClick={() => setOpen('edit')}><Pencil size={20} /></IconButton><IconButton label="Delete challenge" onClick={() => setOpen('delete')}><Trash2 size={20} /></IconButton></>}
        </div>
      </header>
      <Section title={`Picked by ${c.theatre?.name ?? 'ARTANG'}`} show={picks.length}><Wall works={picks} below={pick} /></Section>
      <Section title={picks.length ? 'Everyone else’s answers' : plural(c.entryCount, 'answer so far', 'answers so far')} show={rest.length}><Wall works={rest} below={pick} wide /></Section>
      {!c.works.length && <Empty title={running ? 'Be the first to answer' : 'Nothing here yet'}>{running && 'A photo, a sketch, a tune, a few lines. It doesn’t have to be finished.'}</Empty>}
      {open === 'edit' && <Dialog title="Edit challenge" onClose={() => setOpen(null)}><ChallengeForm initial={c} theatre={c.theatre} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateChallenge(c.id, f); return true; }, 'Saved.')) setOpen(null); }} /></Dialog>}
      {open === 'delete' && <Confirm title="Delete this challenge?" action="Delete" onClose={() => setOpen(null)} onYes={async () => { navigate('/challenges', { replace: true }); await act(() => api.deleteChallenge(c.id), 'Deleted.'); }}>The works people made for it stay on ARTANG, but they’re no longer gathered here. This can’t be undone.</Confirm>}
    </>
  );
}
