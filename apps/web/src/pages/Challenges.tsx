import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Share2, Star, Trash2, Trophy, UserPlus, Vote } from 'lucide-react';
import { DISCIPLINES, type ChallengeCard, type ChallengeDetail, type Discipline, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, timing, useAct, useSession, useShare } from '../lib/api';
import { ChallengePanel, ChallengeRows, ChallengeTile, Chosen, Countdown, VoteButton, Wall, Ways, WinnerTile } from '../components/cards';
import { ShareCard } from '../components/ShareCard';
import { ChallengeForm } from '../components/dialogs';
import { Button, ButtonLink, Chip, Confirm, Dialog, Empty, IconButton, Load, Page, Title } from '../components/ui';
import { Section } from './Home';

const QUICK = 30; // Minutes.

export function Challenges() {
  const { data: me } = useSession(), { act } = useAct(), navigate = useNavigate();
  const [creating, setCreating] = useState(false), [form, setForm] = useState(''), [quick, setQuick] = useState(false);
  const q = useQuery({ queryKey: ['challenges', me?.id], queryFn: () => api.challenges() });
  const { data: winners } = useQuery({ queryKey: ['winners', me?.id], queryFn: () => api.winners() });
  return (
    <Page>
      <div className="flex flex-wrap items-start justify-between gap-x-6">
        <Title sub="One idea, and everyone’s own answer to it. Make something, or come to look and vote.">Challenges</Title>
        {me?.isAdmin && <Button className="mb-7" onClick={() => setCreating(true)}><Plus size={19} />New challenge</Button>}
      </div>
      <Load q={q}>{(cs) => {
        const of = (s: ChallengeCard['state']) => cs.filter((c) => c.state === s), open = of('open');
        // Without a chosen one, KALA's own come first, then whichever ends soonest.
        const week = open.find((c) => c.featured) ?? open.find((c) => !c.theatre) ?? open[0], others = open.filter((c) => c !== week);
        const forms = DISCIPLINES.filter((d) => others.some((c) => c.disciplines.includes(d))), anyQuick = others.some((c) => c.minutes && c.minutes <= QUICK);
        const shown = others.filter((c) => (!form || !c.disciplines.length || c.disciplines.includes(form as Discipline)) && (!quick || (c.minutes && c.minutes <= QUICK)));
        const voting = of('ended').filter((c) => c.voting && c.entryCount > 0), past = of('ended').filter((c) => !voting.includes(c));
        return <>
          <div className="mb-14">{week ? <ChallengePanel c={week} week /> : <Empty title="The next challenge is on its way">{me?.isAdmin ? 'Start one with New challenge. It appears here and on everyone’s Home from its first day.' : 'Come back soon, or look through the past ones.'}</Empty>}</div>
          <Section title="Last chance to vote" show={voting.length}><ul className="space-y-3">{voting.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green-soft p-5"><span className="min-w-0"><span className="block text-xl font-semibold break-words">{c.title}</span><span className="text-green-deep">{plural(c.entryCount, 'answer')}. Voting closes {closes(c)}.</span></span><ButtonLink to={`/challenges/${c.id}`}>{c.myVote ? 'See the answers' : 'Vote'}</ButtonLink></li>))}</ul></Section>
          <Section title="Easy ways in" show={others.length}>
            {others.length > 1 && (forms.length > 0 || anyQuick) && <div className="mb-6 flex flex-wrap gap-2">
              {anyQuick && <Chip on={quick} onClick={() => setQuick(!quick)}>Half an hour or less</Chip>}
              {forms.map((d) => <Chip key={d} on={form === d} onClick={() => setForm(form === d ? '' : d)}>{d}</Chip>)}
            </div>}
            {shown.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{shown.map((c) => <ChallengeTile key={c.id} c={c} />)}</div> : <p className="text-lg text-muted">Nothing like that is running just now.</p>}
          </Section>
          <Section title="Winners’ wall" show={winners?.length ?? 0}><div className="rail grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">{winners?.map((w) => <WinnerTile key={w.work.id} w={w} />)}</div></Section>
          <Section title="Planned, only the people running them see these" show={of('planned').length}><ChallengeRows cs={of('planned')} /></Section>
          <Section title="Past challenges" show={past.length}><ChallengeRows cs={past} /></Section>
        </>;
      }}</Load>
      {creating && <Dialog title="New challenge" onClose={() => setCreating(false)}><ChallengeForm submit="Create challenge" onSubmit={async (f) => { const id = await act(() => api.createChallenge(f)); if (id) navigate(`/challenges/${id}`); }} /></Dialog>}
    </Page>
  );
}

/** "today", "tomorrow" or "on 27 Dec". */
function closes(c: ChallengeCard) {
  const at = new Date(c.votingEndsAt), days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `on ${at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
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
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null), { data: me } = useSession();
  const [mine, setMine] = useState((useLocation().state as { entered?: string } | null)?.entered), card = c.works.find((w) => w.id === mine && !w.membersOnly);
  const running = c.state === 'open', votesFor = (w: WorkCard) => c.audience.find((a) => a.workId === w.id)?.votes ?? null;
  const chosen = c.works.filter((w) => w.picked || votesFor(w) !== null).sort((a, b) => (votesFor(b) ?? 0) - (votesFor(a) ?? 0)), rest = c.works.filter((w) => !chosen.includes(w));
  const below = (w: WorkCard) => <>
    {votesFor(w) !== null && <p className="mt-1.5"><Chosen picked={false} votes={votesFor(w)} /></p>}
    <div className="mt-2 flex flex-wrap gap-2">
      <VoteButton c={c} work={w} />
      {w.ownerId === me?.id && !w.membersOnly && <Button look="soft" onClick={() => setMine(w.id)}><Share2 size={18} />Share card</Button>}
      {admin && <Button look={w.picked ? 'quiet' : 'soft'} aria-label={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onClick={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer a pick.' : `Picked. ${w.owner.displayName} is told.`)}><Star size={18} />{w.picked ? 'Unpick' : 'Pick'}</Button>}
      {admin && running && <Button look="bare" className="!px-1 text-left !whitespace-normal text-muted" onClick={() => act(() => api.setExample(c.id, c.example?.id === w.id ? null : w.id), c.example?.id === w.id ? 'No longer the example.' : 'Newcomers see this as the example.')}>{c.example?.id === w.id ? 'Stop using as example' : 'Use as example'}</Button>}
    </div>
  </>;
  return (
    <>
      <header className="mb-10 rounded-2xl bg-terracotta p-6 sm:p-10">
        <p className="font-medium"><Link to="/challenges" className="underline underline-offset-4">{c.featured ? 'Challenge of the week' : 'Challenge'}</Link>{c.theatre && <> at <Link to={`/theatres/${c.theatre.id}`} className="underline underline-offset-4">{c.theatre.name}</Link></>}, {timing(c)}</p>
        <h1 className="mt-3 max-w-3xl text-[38px] leading-[1.04] font-semibold break-words sm:text-[56px]">{c.title}</h1>
        {c.brief && <p className="mt-4 max-w-2xl text-xl break-words whitespace-pre-line">{c.brief}</p>}
        <Ways c={c} className="mt-4 text-lg" />
        {running && <Countdown until={c.endsAt} className="mt-6" />}
        <div className="mt-7 flex flex-wrap items-center gap-2">
          {running && !c.canEnter && c.theatre ? <ButtonLink to={`/theatres/${c.theatre.id}`} className="!bg-ink !text-canvas hover:!bg-black">Join the theatre to take part</ButtonLink> : running && <ButtonLink to={`/upload/challenge/${c.id}`} className="!bg-ink !text-canvas hover:!bg-black">{c.entered ? 'Add another' : 'Take part'}</ButtonLink>}
          {c.state !== 'planned' && <Button look="quiet" className="!border-transparent" onClick={() => share('challenge', `/challenges/${c.id}`, c.title)}><UserPlus size={18} />{running ? 'Invite a friend' : 'Share'}</Button>}
          {me?.isAdmin && (running || c.featured) && <Button look="bare" onClick={() => act(() => api.featureChallenge(c.id, !c.featured), c.featured ? 'No longer the challenge of the week.' : 'It’s the challenge of the week.')}><Trophy size={18} />{c.featured ? 'Stop featuring' : 'Make challenge of the week'}</Button>}
          {admin && <><IconButton label="Edit challenge" onClick={() => setOpen('edit')}><Pencil size={20} /></IconButton><IconButton label="Delete challenge" onClick={() => setOpen('delete')}><Trash2 size={20} /></IconButton></>}
        </div>
      </header>
      {c.voting && c.works.length > 0 && <div className="mb-10 flex items-start gap-4 rounded-2xl bg-green-soft p-5"><Vote size={26} className="mt-0.5 shrink-0 text-green" /><div>
        <h2 className="text-xl font-semibold">{c.canEnter ? c.myVote ? 'You’ve voted' : 'Choose your favourite' : 'Members are voting'}</h2>
        <p className="text-green-deep">{c.canEnter ? 'Everyone has one vote, and it can move until voting closes' : 'Join the theatre to vote. Voting closes'} {closes(c)}. {c.voterCount ? `${plural(c.voterCount, 'person has', 'people have')} voted. ` : ''}The result stays secret until then.</p></div></div>}
      <Section title={c.state === 'ended' && !c.voting ? 'Winners' : `Picked by ${c.theatre?.name ?? 'KALA'}`} show={chosen.length}><Wall works={chosen} below={below} /></Section>
      <Section title={chosen.length ? 'Everyone else’s answers' : plural(c.entryCount, 'answer so far', 'answers so far')} show={rest.length}><Wall works={rest} below={below} wide /></Section>
      {!c.works.length && <Empty title={running ? 'Be the first to answer' : 'Nothing here yet'}>{running && 'A photo, a sketch, a tune, a few lines. It doesn’t have to be finished.'}</Empty>}
      {card && <ShareCard work={card} onClose={() => setMine(undefined)} />}
      {open === 'edit' && <Dialog title="Edit challenge" onClose={() => setOpen(null)}><ChallengeForm initial={c} theatre={c.theatre} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateChallenge(c.id, f); return true; }, 'Saved.')) setOpen(null); }} /></Dialog>}
      {open === 'delete' && <Confirm title="Delete this challenge?" action="Delete" onClose={() => setOpen(null)} onYes={async () => { navigate('/challenges', { replace: true }); await act(() => api.deleteChallenge(c.id), 'Deleted.'); }}>The works people made for it stay on KALA, but they’re no longer gathered here. This can’t be undone.</Confirm>}
    </>
  );
}
