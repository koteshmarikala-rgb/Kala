import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Flag, Lock, Pencil, Plus, QrCode, Star, Trash2, X } from 'lucide-react';
import { DISCIPLINES, THEATRE_KINDS, type Theatre, type TheatreCard, type TheatreDetail, type TheatreKind, type WorkCard } from '@kala/types';
import type { TheatreFields } from '@kala/schemas';
import { track } from '@kala/analytics';
import { starOf } from '@kala/business-logic';
import { api, plural, useAct, useGate, useSession } from '../lib/api';
import { PickGrid, ShowcaseForm, ShowcaseTile } from '../components/together';
import { ChallengePanel, ChallengeRows, CollectionTile, Cover, Wall, WorkTile } from '../components/cards';
import { PostUpdate, Updates } from '../components/news';
import { Invite } from '../components/Invite';
import { AddEvent, EventDialog, EventRows, StartClub, useEvents } from '../components/events';
import { ChallengeForm, CollectionForm, ReportDialog } from '../components/dialogs';
import { Avatar, Button, ButtonLink, Check, Chip, Confirm, Dialog, Empty, Field, IconButton, Load, Page, Tip, Title } from '../components/ui';
import { Section } from './Home';
import { EmptyStage, FirstSteps, stepsLeft, type Step } from '../components/FirstSteps';
import { Tile } from '../components/Logo';

const place = (t: Theatre) => [THEATRE_KINDS[t.kind], t.city].filter(Boolean).join(', ');
const GOLD = '!bg-marigold !text-ink hover:!bg-[#f2d58d]', ON_DARK = '!text-white hover:!bg-white/10';

export function TheatreTile({ t }: { t: TheatreCard }) {
  return (
    <Link to={`/theatres/${t.id}`} className="hang flex flex-col overflow-hidden rounded-2xl bg-ink text-white transition-transform duration-200 hover:-translate-y-1">
      {t.covers.length > 0 && <span className="grid h-36 auto-cols-fr grid-flow-col gap-0.5">{t.covers.map((u, i) => <img key={i} src={u} alt="" loading="lazy" className="h-36 w-full object-cover" />)}</span>}
      <span className="block p-5"><span className="block text-lg leading-snug title">{t.name}</span><span className="block text-white/75">{t.partOf ? `Club in ${t.partOf.name}` : place(t)}</span>
        <span className="mt-2 flex items-center gap-1.5 text-marigold">{t.visibility === 'members' && <Lock size={15} aria-label="Members only" />}{t.role === 'director' ? 'You’re a director' : t.role ? 'You’re a member' : plural(t.memberCount, 'member')}</span></span>
    </Link>
  );
}

/** One of the person's own theatres, with what is really going on inside it. */
function MyTheatre({ t: card, me }: { t: TheatreCard; me: string }) {
  const navigate = useNavigate(), to = `/theatres/${card.id}`;
  // The same questions the theatre's own page asks, so going inside is instant.
  const { data: t } = useQuery({ queryKey: ['theatre', card.id, me], queryFn: () => api.theatre(card.id) });
  const { data: updates } = useQuery({ queryKey: ['updates', card.id, me], queryFn: () => api.updates(card.id) });
  const star = t && starOf(t), running = t?.challenges.filter((c) => c.state === 'open') ?? [], notice = updates?.[0];
  const facts = [
    star?.kind === 'work' && ['Now on stage', `${star.work.title}, by ${star.work.owner.displayName}`],
    running[0] && ['Challenge', running[0].title + (running.length > 1 ? ` and ${running.length - 1} more` : '')],
    notice && ['Latest notice', notice.body],
    t?.clubs.length && ['Clubs', t.clubs.slice(0, 3).map((c) => c.name).join(', ') + (t.clubs.length > 3 ? ` and ${t.clubs.length - 3} more` : '')],
  ].filter((f): f is [string, string] => !!f);
  return (
    <article>
      <div className="hang relative grid overflow-hidden rounded-2xl bg-ink text-white transition-transform duration-200 hover:-translate-y-1 md:grid-cols-[1.15fr_1fr]">
        <div className="flex min-w-0 flex-col items-start p-6 sm:p-8">
          <p className="flex flex-wrap items-center gap-x-3 text-white/75">{card.partOf ? `Club in ${card.partOf.name}` : place(card)}{card.visibility === 'members' && <span className="inline-flex items-center gap-1.5"><Lock size={15} />Members only</span>}</p>
          <h3 className="mt-1 max-w-full text-2xl sm:text-3xl leading-tight break-words">{card.name}</h3>
          <p className="mt-1 text-marigold">{plural(card.memberCount, 'member')}. {card.role === 'director' ? 'You’re a director' : 'You’re a member'}.</p>
          {facts.length > 0 && <dl className="mt-5 max-w-full space-y-2">{facts.map(([k, v]) => <div key={k} className="sm:flex sm:gap-3"><dt className="shrink-0 text-white/75 sm:w-28">{k}</dt><dd className="line-clamp-2 min-w-0 break-words">{v}</dd></div>)}</dl>}
          {t && updates && !facts.length && <p className="mt-5 text-lg text-white/75">The stage is lit and waiting for its first work.</p>}
          <div className="mt-auto pt-6"><ButtonLink to={to} className={`${GOLD} after:absolute after:inset-0`} aria-label={`Go inside ${card.name}`}>Go inside</ButtonLink></div>
        </div>
        <div className="h-52 min-w-0 text-ink max-md:order-first md:h-full md:min-h-80">
          {star?.kind === 'work' ? <div className="h-full md:absolute md:inset-y-0 md:right-0 md:w-[46.5%] [&>*]:h-full [&>*]:w-full [&>*]:object-cover"><Cover work={star.work} /></div> : t && <EmptyStage className="size-full" />}
        </div>
      </div>
      {t && updates && <FirstSteps t={t} notices={updates.length} onStep={(s) => navigate(s === 'work' ? `/upload/theatre/${t.id}` : `${to}?do=${s}`)} />}
    </article>
  );
}

const IDEAS: { kind: TheatreKind; title: string }[] = [
  { kind: 'university', title: 'Your university' },
  { kind: 'company', title: 'Your workplace' },
  { kind: 'city', title: 'Your city' },
  { kind: 'group', title: 'Your friends' },
];
const INSIDE = [
  ['Now on stage', 'One work or challenge in the spotlight.'],
  ['Challenges', 'One idea, and everyone’s own answer to it.'],
  ['Clubs', 'Smaller groups with a stage of their own.'],
  ['Audience’s choice', 'What people here appreciated most.'],
] as const;

export function Theatres() {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), navigate = useNavigate();
  const [creating, setCreating] = useState<TheatreKind | null>(null), [find, setFind] = useState('');
  const q = useQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const [params, setParams] = useSearchParams(), show = params.get('show') ?? '';
  return (
    <Page>
      <div className="flex flex-wrap items-start justify-between gap-x-6"><Title tip="A university, a company, a city, a group of friends. Each theatre has its own people, stages and challenges.">Theatres</Title><div className="mb-7 empty:hidden">{show === 'clubs' ? <StartClub theatres={q.data ?? []} /> : show === 'events' ? <AddEvent theatres={q.data ?? []} /> : <Button onClick={() => gate(() => setCreating('university'))}><Plus size={19} />Open a theatre</Button>}</div></div>
      <div className="mb-8 flex flex-wrap gap-2">{([['', 'Theatres'], ['clubs', 'Clubs'], ['events', 'Events']] as const).map(([k, label]) => <Chip key={k} on={show === k} onClick={() => setParams(k ? { show: k } : {}, { replace: true })}>{label}</Chip>)}</div>
      <Load q={q}>{(all) => {
        if (show === 'clubs') return <ClubsTab all={all} />;
        if (show === 'events') return <EventsTab />;
        const word = find.trim().toLowerCase(), list = all.filter((t) => `${t.name} ${t.partOf?.name ?? ''} ${place(t)}`.toLowerCase().includes(word));
        const grid = (ts: TheatreCard[]) => <div className="grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">{ts.map((t) => <TheatreTile key={t.id} t={t} />)}</div>,
          rank = (t: TheatreCard) => (t.role === 'director' ? 0 : 2) + (t.partOf ? 1 : 0);
        // The ones they run come first, and a theatre before its clubs.
        const mine = list.filter((t) => t.role).sort((a, b) => rank(a) - rank(b)), rest = list.filter((t) => !t.role && (!t.partOf || !!word));
        return <>
          {all.length > 6 && <input type="search" aria-label="Find a theatre" placeholder="Find a theatre by name or city" className="field mb-8" value={find} onChange={(e) => setFind(e.target.value)} />}
          <Section title="Yours" show={mine.length}>{me && !word ? <div className="space-y-8">{mine.slice(0, 2).map((t) => <MyTheatre key={t.id} t={t} me={me.id} />)}{mine.length > 2 && grid(mine.slice(2))}</div> : grid(mine)}</Section>
          <Section title={mine.length ? 'More theatres' : 'Find yours'} show={rest.length}>{grid(rest)}</Section>
          {!!word && !list.length && <div className="mb-14"><Empty title="No theatre matches that"></Empty></div>}
          {!mine.length && !word && <Section title="Inside every theatre" show={1}><ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">{INSIDE.map(([title, text], i) => <li key={title} className="flex items-start gap-4"><Tile letter={i as 0 | 1 | 2 | 3} className="size-14 shrink-0" /><span className="self-center text-lg leading-snug title">{title}<Tip about={title}>{text}</Tip></span></li>)}</ul></Section>}
          {!word && <Section title="Open one for your own people" show={1}><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{IDEAS.map((i) => (
            <li key={i.kind}><button type="button" onClick={() => gate(() => setCreating(i.kind))} className="flex h-full w-full flex-col items-start rounded-2xl bg-green-soft p-5 text-left transition-colors hover:bg-[#d3e2d9]">
              <span className="text-lg title">{i.title}</span><span className="mt-auto flex pt-4 items-center gap-1.5 font-semibold text-green"><Plus size={18} />Open it</span>
            </button></li>))}</ul></Section>}
        </>;
      }}</Load>
      {creating && <Dialog title="Open a theatre" onClose={() => setCreating(null)}><TheatreForm kind={creating} submit="Open theatre" onSubmit={async (f) => { const id = await act(() => api.createTheatre(f), 'Your theatre is open. You’re its director.'); if (id) { track('theatre_create', { kind: f.kind }); navigate(`/theatres/${id}`); } }} /></Dialog>}
    </Page>
  );
}

/** Clubs live inside theatres. Here they stand side by side, so nobody has to open a theatre to find one. */
function ClubsTab({ all }: { all: TheatreCard[] }) {
  const clubs = all.filter((t) => t.partOf), mine = clubs.filter((c) => c.role), rest = clubs.filter((c) => !c.role);
  const grid = (ts: TheatreCard[]) => <div className="grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">{ts.map((t) => <TheatreTile key={t.id} t={t} />)}</div>;
  return <>
    {!clubs.length ? <Empty title="No clubs yet">{!all.some((t) => t.role && !t.partOf) && 'Join a theatre to start one.'}</Empty> : null}
    <Section title="Your clubs" show={mine.length}>{grid(mine)}</Section>
    <Section title={mine.length ? 'More clubs' : 'Find a club'} show={rest.length}>{grid(rest)}</Section>
  </>;
}

function EventsTab() {
  const q = useEvents();
  return <Load q={q}>{(es) => {
    const mine = es.filter((e) => e.going), rest = es.filter((e) => !e.going);
    return es.length ? <>
      <Section title="You’re going" show={mine.length}><EventRows es={mine} /></Section>
      <Section title={mine.length ? 'Also coming up' : 'Coming up'} show={rest.length}><EventRows es={rest} /></Section>
    </> : <Empty title="Nothing coming up" />;
  }}</Load>;
}

export function TheatrePage() {
  const { id = '', code } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['theatre', id, me?.id], queryFn: () => api.theatre(id) });
  if (code && q.data?.role) return <Navigate to={`/theatres/${id}`} replace />;
  return <Page><Load q={q}>{(t) => <Inside key={t.id} t={t} code={code} me={me?.id} />}</Load></Page>;
}

function Inside({ t, code, me }: { t: TheatreDetail; code?: string; me?: string }) {
  const { act } = useAct(), gate = useGate(), navigate = useNavigate();
  const [params, setParams] = useSearchParams(), stage = params.get('stage') ?? '';
  const [open, setOpen] = useState<'edit' | 'delete' | 'leave' | 'report' | 'challenge' | 'news' | 'invite' | 'star' | 'club' | 'collection' | 'showcase' | 'event' | null>(null), close = () => setOpen(null);
  const [releasing, setReleasing] = useState<TheatreCard | null>(null), [everything, setEverything] = useState(false), [skipped, setSkipped] = useState(false);
  const { data: updates } = useQuery({ queryKey: ['updates', t.id, me], queryFn: () => api.updates(t.id), enabled: t.canWatch });
  const { data: events } = useEvents(t.id, t.canWatch);
  // The list of theatres sends a director straight to a step, as ?do=invite. Any member can start a club.
  const asked = params.get('do');
  useEffect(() => { if (!asked) return; if (t.canManage && (['edit', 'news', 'invite', 'challenge'] as const).some((s) => s === asked)) setOpen(asked as Step & 'edit'); if (asked === 'club' && t.role && !t.partOf) setOpen('club'); setParams({}, { replace: true, preventScrollReset: true }); }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const settingUp = !skipped && !t.challenges.length && stepsLeft(t, updates?.length ?? 0) > 0;
  const step = (s: Step) => { if (s === 'work') navigate(`/upload/theatre/${t.id}`); else setOpen(s); };
  const star = starOf(t), what = t.partOf ? 'club' : 'theatre';
  const running = t.challenges.filter((c) => c.state === 'open' && !(star?.kind === 'challenge' && star.challenge.id === c.id)), others = t.challenges.filter((c) => c.state !== 'open');
  const stages = DISCIPLINES.filter((d) => t.works.some((w) => w.discipline === d));
  const board = !!updates?.length || t.canManage, clubs = !t.partOf && (t.clubs.length > 0 || !!t.role), shown = t.works.filter((w) => !stage || w.discipline === stage);
  const invited = !t.needsInvite || !!code, canJoin = !t.role && invited && (!t.partOf || t.partOf.joined || !t.partOf.needsInvite);
  const join = () => gate(async () => { if (await act(async () => { await api.joinTheatre(t.id, code); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: !!code }); });
  const pick = t.canManage ? (w: WorkCard) => <Button look={w.picked ? 'quiet' : 'soft'} className="mt-2" aria-label={`${w.picked ? 'Unpick' : 'Pick'} ${w.title}`} onClick={() => act(() => api.setPicked(w.id, !w.picked), w.picked ? 'No longer picked.' : `Picked. ${w.owner.displayName} is told.`)}><Star size={18} />{w.picked ? 'Unpick' : 'Pick'}</Button> : undefined;
  const curating = t.collections.length > 0 || (!!t.role && t.works.length > 0), showing = t.showcases.length > 0 || (t.canManage && t.works.length > 1);
  return (
    <>
      {t.hidden && <p role="status" className="mb-5 rounded-xl bg-marigold px-5 py-3">KALA has hidden this theatre. Only its directors and KALA moderators can see it.</p>}
      <header className={`mb-14 grid items-center gap-8 rounded-2xl bg-ink p-6 text-white sm:p-10 ${star || t.role ? 'lg:grid-cols-[1fr_1.1fr]' : ''}`}>
        <div className="min-w-0">
          {t.partOf && <p className="mb-1 text-marigold">A club in <Link to={`/theatres/${t.partOf.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{t.partOf.name}</Link></p>}
          <p className="flex flex-wrap items-center gap-x-3 text-white/75">{t.partOf ? t.city : place(t)}{t.visibility === 'members' && <span className="inline-flex items-center gap-1.5"><Lock size={15} />Members only</span>}</p>
          <h1 className="mt-2 text-2xl sm:text-4xl leading-[1.2] break-words">{t.name}</h1>
          {t.about && <p className="mt-4 max-w-2xl text-base sm:text-lg break-words whitespace-pre-line text-white/85">{t.about}</p>}
          <p className="mt-4 text-marigold">{plural(t.memberCount, 'member')}</p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {canJoin && <Button className={`${GOLD} max-sm:w-full`} onClick={join}>Join this {what}</Button>}
            {t.role && <ButtonLink className={GOLD} to={`/upload/theatre/${t.id}`}>Go on stage</ButtonLink>}
            {t.role && <Button look="bare" className={`border border-white/50 ${ON_DARK}`} onClick={() => setOpen('invite')}><QrCode size={18} />Invite people</Button>}
            {t.role && t.memberCount > 1 && <Button look="bare" className={ON_DARK} onClick={() => setOpen('leave')}>Leave</Button>}
            {t.canManage && <><IconButton label={`Edit ${what}`} className="hover:!bg-white/10" onClick={() => setOpen('edit')}><Pencil size={20} /></IconButton><IconButton label={`Close ${what}`} className="hover:!bg-white/10" onClick={() => setOpen('delete')}><Trash2 size={20} /></IconButton></>}
            {t.role !== 'director' && <IconButton label={`Report ${what}`} className="hover:!bg-white/10" onClick={() => gate(() => setOpen('report'))}><Flag size={20} /></IconButton>}
          </div>
          {canJoin && <p className="mt-4 max-w-xl text-white/75">{t.partOf && !t.partOf.joined && `You’ll join ${t.partOf.name} too. `}{t.visibility === 'public' ? 'Anyone signed in can see who belongs.' : 'Members can see who belongs.'}</p>}
          {!t.role && !canJoin && <p className="mt-4 max-w-xl text-white/75">{invited ? `To join this club, join ${t.partOf?.name} first.` : 'To join, ask a member for the invite link.'}</p>}
        </div>
        {t.canWatch && star && <div className="min-w-0">
          <div className="mb-3 flex min-h-11 items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg"><Star size={18} className="fill-marigold text-marigold" />Now on stage</h2>{t.canManage && <Button look="bare" className={ON_DARK} onClick={() => setOpen('star')}>Change</Button>}</div>
          {star.kind === 'work' ? <>
            <Link to={`/w/${star.work.id}`} aria-label={`${star.work.title} by ${star.work.owner.displayName}`} className="block h-72 overflow-hidden rounded-[4px] text-ink sm:h-96 [&>*]:h-full [&>*]:object-cover"><Cover work={star.work} /></Link>
            <p className="mt-3 text-lg leading-snug title break-words"><Link to={`/w/${star.work.id}`}>{star.work.title}</Link></p>
            <p className="text-white/75"><Link to={`/u/${star.work.owner.username}`} className="hover:text-white">{star.work.owner.displayName}</Link>, {star.work.discipline.toLowerCase()}</p>
          </> : <ChallengePanel c={star.challenge} inside stacked />}
        </div>}
        {t.role && !star && <EmptyStage className="w-full overflow-hidden rounded-xl max-sm:h-44 sm:h-80" />}
      </header>
      {updates && <FirstSteps t={t} notices={updates.length} onStep={step} onHide={() => setSkipped(true)} page />}
      {!t.canWatch ? <Empty title={`This ${what} is for its members`} /> : <>
        {(running.length > 0 || (t.canManage && !settingUp)) && <div className="mb-14 space-y-6">
          {running.map((c) => <ChallengePanel key={c.id} c={c} inside />)}
          {t.canManage && !settingUp && <Button look="quiet" onClick={() => setOpen('challenge')}><Plus size={19} />New challenge</Button>}
        </div>}
        {showing && <section className="mb-14">
          <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3"><h2 className="text-xl sm:text-2xl leading-tight">{t.showcases.length === 1 ? 'Showcase' : 'Showcases'}<Tip about="Showcases">The best of this {what} as an exhibition: a page of its own that people walk through, ready to share anywhere.</Tip></h2>{t.canManage && <Button look="quiet" onClick={() => setOpen('showcase')}><Plus size={19} />New showcase</Button>}</div>
          {t.showcases.length ? <div className={`grid gap-6 ${t.showcases.length === 1 ? '' : 'sm:grid-cols-2'}`}>{t.showcases.map((s) => <ShowcaseTile key={s.id} s={s} inside />)}</div> : <Nothing />}
        </section>}
        {(!!events?.length || (events && t.canManage)) && <section className="mb-14">
          <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3"><h2 className="text-xl sm:text-2xl leading-tight">Events<Tip about="Events">What’s coming up here{t.partOf ? '' : ' and in its clubs'}. Others see how many are going, never who.</Tip></h2>{t.canManage && <Button look="quiet" onClick={() => setOpen('event')}><Plus size={19} />Add an event</Button>}</div>
          {events.length ? <EventRows es={events} inside={t.id} /> : <Nothing />}
        </section>}
        {(board || clubs) && <div className={`mb-14 grid items-start gap-x-10 gap-y-14 ${board && clubs ? 'lg:grid-cols-2' : ''}`}>
          {board && <section className="min-w-0">
            <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3"><h2 className="text-xl sm:text-2xl leading-tight">Notice board<Tip about="Notice board">News for members, such as the next meeting, show or idea. It appears on their homepage too.</Tip></h2>{t.canManage && <Button look="quiet" onClick={() => setOpen('news')}><Plus size={19} />Post a notice</Button>}</div>
            {updates?.length ? <div className="rounded-2xl bg-surface p-5 sm:p-6"><Updates updates={everything ? updates : updates.slice(0, 3)} inside />{updates.length > 3 && !everything && <button type="button" className="mt-3 min-h-11 underline" onClick={() => setEverything(true)}>Older notices</button>}</div> : <Nothing />}
          </section>}
          {clubs && <section className="min-w-0">
            <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3"><h2 className="text-xl sm:text-2xl leading-tight">Clubs<Tip about="Clubs">Dance, film, poetry: smaller groups with a stage of their own. Any member can start one.</Tip></h2>{t.role && <Button look="quiet" onClick={() => setOpen('club')}><Plus size={19} />Start a club</Button>}</div>
            {t.clubs.length ? <ul className="space-y-3">{t.clubs.map((c) => <ClubRow key={c.id} c={c} onRelease={t.canManage ? () => setReleasing(c) : undefined} />)}</ul> : <Nothing />}
          </section>}
        </div>}
        {t.loved.length > 0 && t.works.length > 3 && <section className="mb-14">
          <h2 className="mb-5 text-xl sm:text-2xl leading-tight">Audience’s choice<Tip about="Audience’s choice">What people here appreciated most this week.</Tip></h2>
          <div className="rail grid gap-6 sm:grid-cols-3">{t.loved.map((w) => <WorkTile key={w.id} work={w} crop />)}</div>
        </section>}
        <section className="mb-14">
          <h2 className="mb-5 text-xl sm:text-2xl leading-tight">On stage</h2>
          {stages.length > 1 && <div className="mb-7 flex flex-wrap gap-2">{['', ...stages].map((d) => <Chip key={d} on={stage === d} onClick={() => setParams(d ? { stage: d } : {}, { replace: true, preventScrollReset: true })}>{d || 'Every stage'}</Chip>)}</div>}
          {shown.length ? <Wall key={stage} works={shown} wide below={pick} /> : <Empty title={stage ? 'Nothing on this stage yet' : 'The stage is empty'}>{t.role && <ButtonLink to={`/upload/theatre/${t.id}`} className="mt-2">Go on stage</ButtonLink>}</Empty>}
        </section>
        {curating && <section className="mb-14">
          <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3"><h2 className="text-xl sm:text-2xl leading-tight">Collections<Tip about="Collections">Works gathered around one idea, together. Any member can start a collection, and everyone can add to it.</Tip></h2>{t.role && <Button look="quiet" onClick={() => setOpen('collection')}><Plus size={19} />New collection</Button>}</div>
          {t.collections.length ? <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{t.collections.map((c) => <CollectionTile key={c.id} c={c} showOwner={false} />)}</div> : <Nothing />}
        </section>}
        <Section title="Other challenges" show={others.length}><ChallengeRows cs={others} inside /></Section>
        <Section title="Members" show={t.people.length}>
          <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{t.people.map(({ person: p, role }) => (
            <li key={p.id} className="min-w-0 border-b border-line py-3">
              <Link to={`/u/${p.username}`} className="flex items-center gap-3"><Avatar person={p} size={44} /><span className="min-w-0"><span className="block truncate font-semibold">{p.displayName}</span><span className="block truncate text-muted">{role === 'director' ? 'Director' : p.disciplines.slice(0, 2).join(', ')}</span></span></Link>
              {t.canManage && p.id !== me && <div className="mt-1 flex flex-wrap gap-x-4 pl-14 text-base text-muted">
                <button type="button" className="min-h-11 underline" onClick={() => act(() => api.setTheatreRole(t.id, p.id, role === 'director' ? 'member' : 'director'), role === 'director' ? `${p.displayName} is a member now.` : `${p.displayName} is a director now.`)}>{role === 'director' ? 'Make a member' : 'Make a director'}</button>
                {role === 'member' && <button type="button" className="min-h-11 underline" onClick={() => act(() => api.setTheatreRole(t.id, p.id, 'removed'), `${p.displayName} is no longer a member.`)}>Remove</button>}
              </div>}
            </li>))}
          </ul>
        </Section>
      </>}
      {open === 'challenge' && <Dialog title="New challenge" onClose={close}><ChallengeForm theatre={t} submit="Create challenge" onSubmit={async (f) => { const id = await act(() => api.createChallenge(f, t.id)); if (id) navigate(`/challenges/${id}`); }} /></Dialog>}
      {open === 'collection' && <Dialog title="New collection" onClose={close}><CollectionForm theatreId={t.id} submit="Create collection" onSubmit={async (f) => { const id = await act(() => api.createCollection(f)); if (id) { track('collection_create', { source: 'theatre' }); navigate(`/c/${id}`); } }} /></Dialog>}
      {open === 'showcase' && <ShowcaseForm theatreId={t.id} onClose={close} onSaved={(id) => navigate(`/showcases/${id}`)} />}
      {open === 'news' && <PostUpdate kind="update" theatre={t} onClose={close} />}
      {open === 'event' && <EventDialog theatre={t} onClose={close} />}
      {open === 'invite' && <Invite theatre={t} onClose={close} />}
      {open === 'star' && <ChooseStar t={t} onClose={close} />}
      {open === 'club' && <Dialog title={`Start a club in ${t.name}`} onClose={close}><TheatreForm home={t} submit="Start club" onSubmit={async (f) => { const id = await act(() => api.createTheatre(f, t.id), 'Your club is open. You’re its director.'); if (id) { track('theatre_create', { kind: 'club' }); navigate(`/theatres/${id}`); } }} /></Dialog>}
      {releasing && <Confirm title={`Take ${releasing.name} off this page?`} action="Take it off" onClose={() => setReleasing(null)} onYes={async () => { const c = releasing; setReleasing(null); await act(() => api.releaseClub(c.id), `${c.name} is a theatre of its own now.`); }}>It carries on as a theatre of its own, with the same people and works. Only a new club can be added here, so it can’t be put back.</Confirm>}
      {open === 'edit' && <Dialog title={`Edit ${what}`} onClose={close}><TheatreForm initial={t} club={!!t.partOf} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateTheatre(t.id, f); return true; }, 'Saved.')) close(); }} /></Dialog>}
      {open === 'report' && <ReportDialog type="theatre" id={t.id} what={t.name} onClose={close} />}
      {open === 'leave' && <Confirm title={`Leave ${t.name}?`} action="Leave" onClose={close} onYes={async () => { close(); await act(() => api.leaveTheatre(t.id), 'You’ve left.'); }}>Work you shared here stays here. To take it away, delete it first.{t.clubs.length > 0 && ' You stay in the clubs you’ve joined here until you leave them too.'}{t.needsInvite && ' You’ll need an invite link to come back.'}</Confirm>}
      {open === 'delete' && <Confirm title={`Close this ${what} for good?`} action="Close it" onClose={close} onYes={async () => { navigate('/theatres', { replace: true }); await act(() => api.deleteTheatre(t.id), 'Closed.'); }}>Its challenges are deleted with it. Public works stay on KALA, and members-only works become visible to their owner alone.{t.clubs.length > 0 && ' Its clubs carry on as theatres of their own.'} This can’t be undone.</Confirm>}
    </>
  );
}

const Nothing = () => <p className="text-base text-muted">Nothing yet</p>;

function ClubRow({ c, onRelease }: { c: TheatreCard; onRelease?: () => void }) {
  return (
    <li className="flex items-center rounded-2xl bg-surface pr-2">
      <Link to={`/theatres/${c.id}`} className="flex min-w-0 flex-1 items-center gap-4 rounded-2xl p-3 hover:bg-ink/5">
        {c.covers[0] ? <img src={c.covers[0]} alt="" loading="lazy" className="size-20 shrink-0 rounded-xl object-cover" /> : <span className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-ink text-2xl title text-marigold">{[...c.name][0]}</span>}
        <span className="min-w-0"><span className="block text-lg leading-snug title break-words">{c.name}</span>
          {c.about && <span className="line-clamp-1 text-muted">{c.about}</span>}
          <span className="flex items-center gap-1.5 text-base text-green">{c.visibility === 'members' && <Lock size={14} aria-label="Members only" />}{c.role === 'director' ? 'You’re a director' : c.role ? 'You’re a member' : plural(c.memberCount, 'member')}</span></span>
      </Link>
      {onRelease && <IconButton label={`Take ${c.name} off this page`} className="text-muted" onClick={onRelease}><X size={19} /></IconButton>}
    </li>
  );
}

function ChooseStar({ t, onClose }: { t: TheatreDetail; onClose: () => void }) {
  const { act } = useAct(), open = t.challenges.filter((c) => c.state === 'open');
  const choose = async (star: TheatreDetail['star']) => { if (await act(async () => { await api.setStar(t.id, star); return true; }, star ? 'Now on stage.' : 'KALA chooses from now on.')) onClose(); };
  const mark = (kind: 'work' | 'challenge', id: string) => t.star?.kind === kind && t.star.id === id;
  return (
    <Dialog title="Who’s on stage now?" onClose={onClose}>
      <p className="mb-4 text-muted">The maker of the work is told.</p>
      {open.length > 0 && <ul className="mb-4 space-y-2">{open.map((c) => <li key={c.id}><button type="button" aria-pressed={mark('challenge', c.id)} onClick={() => choose({ kind: 'challenge', id: c.id })} className="w-full rounded-xl bg-terracotta px-4 py-3 text-left font-semibold aria-pressed:outline-3 aria-pressed:outline-ink">{c.title}</button></li>)}</ul>}
      <PickGrid works={t.works} isOn={(w) => mark('work', w.id)} onPick={(w) => choose({ kind: 'work', id: w.id })} />
      {t.star && <Button look="quiet" className="mt-5 w-full" onClick={() => choose(null)}>Let KALA choose</Button>}
    </Dialog>
  );
}

/** `home` is the theatre a new club belongs to. `club` is for editing one. */
function TheatreForm({ initial, home, club = !!home, kind = 'university', submit, onSubmit }: { kind?: TheatreKind; initial?: Theatre; home?: Theatre; club?: boolean; submit: string; onSubmit: (f: TheatreFields) => void }) {
  const [f, setF] = useState<TheatreFields>({ name: initial?.name ?? '', kind: initial?.kind ?? (home ? 'group' : kind), about: initial?.about ?? '', city: initial?.city ?? home?.city ?? '', visibility: initial?.visibility ?? home?.visibility ?? 'public', needsInvite: initial?.needsInvite ?? false });
  const set = (p: Partial<TheatreFields>) => setF((x) => ({ ...x, ...p }));
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(f); }}>
      <Field label="Name">{(id) => <input id={id} className="field" autoFocus maxLength={80} value={f.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
      {!club && <Field label="What is it?">{(id) => <select id={id} className="field" value={f.kind} onChange={(e) => set({ kind: e.target.value as TheatreKind })}>{Object.entries(THEATRE_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>}</Field>}
      <Field label="Who it’s for (optional)">{(id) => <textarea id={id} className="field" rows={3} maxLength={1000} value={f.about} onChange={(e) => set({ about: e.target.value })} />}</Field>
      <Field label="City (optional)">{(id) => <input id={id} className="field" maxLength={60} value={f.city} onChange={(e) => set({ city: e.target.value })} />}</Field>
      {home?.visibility === 'members' ? <p className="rounded-xl bg-green-soft px-4 py-3">Only the club’s own members see the work inside, because {home.name} is for members.</p> : <Check checked={f.visibility === 'members'} onChange={(on) => set({ visibility: on ? 'members' : 'public' })}>Only members can see the work inside. Its name and description stay public.</Check>}
      {initial?.visibility === 'public' && f.visibility === 'members' && <p className="rounded-xl bg-marigold px-4 py-3">Work already here becomes members-only too, and stays that way if you open up again.{!club && ' Its clubs close as well, each to its own members.'}</p>}
      <Check checked={f.needsInvite} onChange={(needsInvite) => set({ needsInvite })}>People need an invite link to join</Check>
      <Button type="submit" className="w-full">{submit}</Button>
    </form>
  );
}
