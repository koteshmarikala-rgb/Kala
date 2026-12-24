import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Flag, Lock, Pencil, Plus, Star, Trash2, UserPlus } from 'lucide-react';
import { DISCIPLINES, THEATRE_KINDS, type Theatre, type TheatreCard, type TheatreDetail, type TheatreKind, type WorkCard } from '@kala/types';
import type { TheatreFields } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, plural, useAct, useGate, useSession, useShare } from '../lib/api';
import { ChallengePanel, ChallengeRows, Cover, Wall } from '../components/cards';
import { PostUpdate, Updates } from '../components/news';
import { ChallengeForm, ReportDialog } from '../components/dialogs';
import { Avatar, Button, ButtonLink, Check, Chip, Confirm, Dialog, Empty, Field, IconButton, Load, Page, Title } from '../components/ui';
import { Section } from './Home';

const place = (t: Theatre) => [THEATRE_KINDS[t.kind], t.city].filter(Boolean).join(', ');
const GOLD = '!bg-marigold !text-ink hover:!bg-[#f2d58d]', ON_DARK = '!text-white hover:!bg-white/10';

export function TheatreTile({ t }: { t: TheatreCard }) {
  return (
    <Link to={`/theatres/${t.id}`} className="hang flex flex-col overflow-hidden rounded-2xl bg-ink text-white transition-transform duration-200 hover:-translate-y-1">
      {t.covers.length > 0 && <span className="grid h-36 auto-cols-fr grid-flow-col gap-0.5">{t.covers.map((u, i) => <img key={i} src={u} alt="" loading="lazy" className="h-36 w-full object-cover" />)}</span>}
      <span className="block p-5"><span className="block text-xl leading-snug font-semibold">{t.name}</span><span className="block text-white/75">{place(t)}</span>
        <span className="mt-2 flex items-center gap-1.5 text-marigold">{t.visibility === 'members' && <Lock size={15} aria-label="Members only" />}{t.role === 'director' ? 'You’re a director' : t.role ? 'You’re a member' : plural(t.memberCount, 'member')}</span></span>
    </Link>
  );
}

export function Theatres() {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), navigate = useNavigate();
  const [creating, setCreating] = useState(false), [find, setFind] = useState('');
  const q = useQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  return (
    <Page>
      <div className="flex flex-wrap items-start justify-between gap-x-6"><Title sub="A university, a company, a city, a group of friends. Each theatre has its own people, stages and challenges.">Theatres</Title><Button className="mb-7" onClick={() => gate(() => setCreating(true))}><Plus size={19} />Open a theatre</Button></div>
      <Load q={q}>{(all) => {
        const word = find.trim().toLowerCase(), list = all.filter((t) => `${t.name} ${place(t)}`.toLowerCase().includes(word));
        const grid = (ts: TheatreCard[]) => <div className="grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">{ts.map((t) => <TheatreTile key={t.id} t={t} />)}</div>;
        const mine = list.filter((t) => t.role), rest = list.filter((t) => !t.role);
        return <>
          {all.length > 6 && <input type="search" aria-label="Find a theatre" placeholder="Find a theatre by name or city" className="field mb-8" value={find} onChange={(e) => setFind(e.target.value)} />}
          <Section title="Yours" show={mine.length}>{grid(mine)}</Section>
          <Section title={mine.length ? 'More theatres' : 'Find yours'} show={rest.length}>{grid(rest)}</Section>
          {!list.length && <Empty title={all.length ? 'No theatre matches that' : 'No theatres yet'}>Open the first one for your university, your workplace or your friends.</Empty>}
        </>;
      }}</Load>
      {creating && <Dialog title="Open a theatre" onClose={() => setCreating(false)}><TheatreForm submit="Open theatre" onSubmit={async (f) => { const id = await act(() => api.createTheatre(f), 'Your theatre is open. You’re its director.'); if (id) { track('theatre_create', { kind: f.kind }); navigate(`/theatres/${id}`); } }} /></Dialog>}
    </Page>
  );
}

export function TheatrePage() {
  const { id = '', code } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['theatre', id, me?.id], queryFn: () => api.theatre(id) });
  if (code && q.data?.role) return <Navigate to={`/theatres/${id}`} replace />;
  return <Page><Load q={q}>{(t) => <Inside key={t.id} t={t} code={code} me={me?.id} />}</Load></Page>;
}

function Inside({ t, code, me }: { t: TheatreDetail; code?: string; me?: string }) {
  const { act } = useAct(), gate = useGate(), navigate = useNavigate(), share = useShare();
  const [params, setParams] = useSearchParams(), stage = params.get('stage') ?? '';
  const [open, setOpen] = useState<'edit' | 'delete' | 'leave' | 'report' | 'challenge' | 'news' | null>(null), close = () => setOpen(null);
  const { data: updates } = useQuery({ queryKey: ['updates', t.id, me], queryFn: () => api.updates(t.id), enabled: t.canWatch });
  const running = t.challenges.filter((c) => c.state === 'open'), others = t.challenges.filter((c) => c.state !== 'open');
  const stages = DISCIPLINES.filter((d) => t.works.some((w) => w.discipline === d));
  const centre = t.works.filter((w) => w.picked).slice(0, 3), shown = t.works.filter((w) => !stage || w.discipline === stage);
  const canJoin = !t.role && (!t.needsInvite || !!code);
  const join = () => gate(async () => { if (await act(async () => { await api.joinTheatre(t.id, code); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: !!code }); });
  const pick = t.canManage ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} className="mt-2" aria-label={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onClick={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer centre stage.' : `On centre stage. ${w.owner.displayName} is told.`)}><Star size={18} />{w.picked ? 'Take off centre stage' : 'Put centre stage'}</Button> : undefined;
  return (
    <>
      {t.hidden && <p role="status" className="mb-5 rounded-xl bg-marigold px-5 py-3">KALA has hidden this theatre. Only its directors and KALA moderators can see it.</p>}
      <header className={`mb-14 grid items-center gap-8 rounded-2xl bg-ink p-6 text-white sm:p-10 ${centre.length ? 'lg:grid-cols-[1fr_1.1fr]' : ''}`}>
        <div>
          <p className="flex flex-wrap items-center gap-x-3 text-white/75">{place(t)}{t.visibility === 'members' && <span className="inline-flex items-center gap-1.5"><Lock size={15} />Members only</span>}</p>
          <h1 className="mt-2 text-[38px] leading-[1.04] font-semibold break-words sm:text-[54px]">{t.name}</h1>
          {t.about && <p className="mt-4 max-w-2xl text-xl break-words whitespace-pre-line text-white/85">{t.about}</p>}
          <p className="mt-4 text-marigold">{plural(t.memberCount, 'member')}</p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {canJoin && <Button className={GOLD} onClick={join}>Join this theatre</Button>}
            {t.role && <ButtonLink className={GOLD} to={`/upload/theatre/${t.id}`}>Go on stage</ButtonLink>}
            {t.role && <Button look="bare" className={`border border-white/50 ${ON_DARK}`} onClick={() => share('theatre', t.needsInvite ? `/theatres/${t.id}/join/${t.inviteCode}` : `/theatres/${t.id}`, t.name)}><UserPlus size={18} />Invite people</Button>}
            {t.role && <Button look="bare" className={ON_DARK} onClick={() => setOpen('leave')}>Leave</Button>}
            {t.canManage && <><IconButton label="Edit theatre" className="hover:!bg-white/10" onClick={() => setOpen('edit')}><Pencil size={20} /></IconButton><IconButton label="Close theatre" className="hover:!bg-white/10" onClick={() => setOpen('delete')}><Trash2 size={20} /></IconButton></>}
            {t.role !== 'director' && <IconButton label="Report theatre" className="hover:!bg-white/10" onClick={() => gate(() => setOpen('report'))}><Flag size={20} /></IconButton>}
          </div>
          {canJoin && <p className="mt-4 max-w-xl text-white/75">Come to perform or to watch. Members can see who else belongs{t.visibility === 'public' && ', and so can anyone signed in to KALA'}. You can leave at any time.</p>}
          {!t.role && !canJoin && <p className="mt-4 max-w-xl text-white/75">To join, ask a member for the invite link.</p>}
        </div>
        {centre.length > 0 && <div>
          <h2 className="mb-3 text-lg text-white/75">Centre stage</h2>
          <div className="grid h-64 auto-cols-fr grid-flow-col gap-2 sm:h-96">{centre.map((w) => <Link key={w.id} to={`/w/${w.id}`} aria-label={`${w.title} by ${w.owner.displayName}`} className="block min-w-0 overflow-hidden rounded-[4px] text-ink [&>*]:h-full [&>*]:object-cover"><Cover work={w} /></Link>)}</div>
        </div>}
      </header>
      {!t.canWatch ? <Empty title="This theatre is for its members">Join to see what’s on its stages.</Empty> : <>
        {(running.length > 0 || t.canManage) && <div className="mb-14 space-y-6">
          {running.map((c) => <ChallengePanel key={c.id} c={c} inside />)}
          {t.canManage && <Button look="quiet" onClick={() => setOpen('challenge')}><Plus size={19} />New challenge</Button>}
        </div>}
        {(!!updates?.length || t.canManage) && <section className="mb-14">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-[28px] leading-tight font-semibold">News</h2>{t.canManage && <Button look="quiet" onClick={() => setOpen('news')}><Plus size={19} />Post news</Button>}</div>
          {updates?.length ? <div className="rounded-2xl bg-surface p-5 sm:p-6"><Updates updates={updates.slice(0, 5)} inside /></div> : <p className="text-lg text-muted">Tell your members about the next meeting, show or idea. It appears on their homepage.</p>}
        </section>}
        <section className="mb-14">
          <h2 className="mb-5 text-[28px] leading-tight font-semibold">On stage</h2>
          {stages.length > 1 && <div className="mb-7 flex flex-wrap gap-2">{['', ...stages].map((d) => <Chip key={d} on={stage === d} onClick={() => setParams(d ? { stage: d } : {}, { replace: true, preventScrollReset: true })}>{d || 'Every stage'}</Chip>)}</div>}
          {shown.length ? <Wall key={stage} works={shown} wide below={pick} /> : <Empty title={stage ? 'Nothing on this stage yet' : 'The stage is empty'}>{t.role ? <>Share something, or invite the people whose work you’d like to see here.<div className="mt-4"><ButtonLink to={`/upload/theatre/${t.id}`}>Go on stage</ButtonLink></div></> : 'Come back soon.'}</Empty>}
        </section>
        <Section title="Other challenges" show={others.length}><ChallengeRows cs={others} inside /></Section>
        <Section title="Members" show={t.people.length}>
          <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{t.people.map(({ person: p, role }) => (
            <li key={p.id} className="border-b border-line py-3">
              <Link to={`/u/${p.username}`} className="flex items-center gap-3"><Avatar person={p} size={44} /><span className="min-w-0"><span className="block truncate font-semibold">{p.displayName}</span><span className="block truncate text-muted">{role === 'director' ? 'Director' : p.disciplines.slice(0, 2).join(', ')}</span></span></Link>
              {t.canManage && p.id !== me && <div className="mt-1 flex flex-wrap gap-x-4 pl-14 text-[15px] text-muted">
                <button type="button" className="min-h-11 underline" onClick={() => act(() => api.setTheatreRole(t.id, p.id, role === 'director' ? 'member' : 'director'), role === 'director' ? `${p.displayName} is a member now.` : `${p.displayName} is a director now.`)}>{role === 'director' ? 'Make a member' : 'Make a director'}</button>
                {role === 'member' && <button type="button" className="min-h-11 underline" onClick={() => act(() => api.setTheatreRole(t.id, p.id, 'removed'), `${p.displayName} is no longer a member.`)}>Remove</button>}
              </div>}
            </li>))}
          </ul>
        </Section>
      </>}
      {open === 'challenge' && <Dialog title="New challenge" onClose={close}><ChallengeForm theatre={t} submit="Create challenge" onSubmit={async (f) => { const id = await act(() => api.createChallenge(f, t.id)); if (id) navigate(`/challenges/${id}`); }} /></Dialog>}
      {open === 'news' && <PostUpdate kind="update" theatre={t} onClose={close} />}
      {open === 'edit' && <Dialog title="Edit theatre" onClose={close}><TheatreForm initial={t} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateTheatre(t.id, f); return true; }, 'Saved.')) close(); }} /></Dialog>}
      {open === 'report' && <ReportDialog type="theatre" id={t.id} what={t.name} onClose={close} />}
      {open === 'leave' && <Confirm title={`Leave ${t.name}?`} action="Leave" onClose={close} onYes={async () => { close(); await act(() => api.leaveTheatre(t.id), 'You’ve left.'); }}>Work you shared here stays here. To take it away, delete it first.{t.needsInvite && ' You’ll need an invite link to come back.'}</Confirm>}
      {open === 'delete' && <Confirm title="Close this theatre for good?" action="Close it" onClose={close} onYes={async () => { navigate('/theatres', { replace: true }); await act(() => api.deleteTheatre(t.id), 'Closed.'); }}>Its challenges are deleted with it. Public works stay on KALA, and members-only works become visible to their owner alone. This can’t be undone.</Confirm>}
    </>
  );
}

function TheatreForm({ initial, submit, onSubmit }: { initial?: Theatre; submit: string; onSubmit: (f: TheatreFields) => void }) {
  const [f, setF] = useState<TheatreFields>({ name: initial?.name ?? '', kind: initial?.kind ?? 'university', about: initial?.about ?? '', city: initial?.city ?? '', visibility: initial?.visibility ?? 'public', needsInvite: initial?.needsInvite ?? false });
  const set = (p: Partial<TheatreFields>) => setF((x) => ({ ...x, ...p }));
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(f); }}>
      <Field label="Name">{(id) => <input id={id} className="field" autoFocus maxLength={80} value={f.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="What is it?">{(id) => <select id={id} className="field" value={f.kind} onChange={(e) => set({ kind: e.target.value as TheatreKind })}>{Object.entries(THEATRE_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>}</Field>
      <Field label="Who it’s for (optional)">{(id) => <textarea id={id} className="field" rows={3} maxLength={1000} value={f.about} onChange={(e) => set({ about: e.target.value })} />}</Field>
      <Field label="City (optional)">{(id) => <input id={id} className="field" maxLength={60} value={f.city} onChange={(e) => set({ city: e.target.value })} />}</Field>
      <Check checked={f.visibility === 'members'} onChange={(on) => set({ visibility: on ? 'members' : 'public' })}>Only members can see the work inside. Its name and description stay public.</Check>
      {initial?.visibility === 'public' && f.visibility === 'members' && <p className="rounded-xl bg-marigold px-4 py-3">Work already here becomes members-only too, and stays that way if you open up again.</p>}
      <Check checked={f.needsInvite} onChange={(needsInvite) => set({ needsInvite })}>People need an invite link to join</Check>
      <Button type="submit" className="w-full">{submit}</Button>
    </form>
  );
}
