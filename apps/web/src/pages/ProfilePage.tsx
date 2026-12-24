import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Armchair, Brush, Layers, Lock, MessageCircle, Mic, Pin, Star, Trophy, X } from 'lucide-react';
import { BADGES, STAGE_ROLES, type Badge, type ProfileDetail, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useGate, useSession } from '../lib/api';
import { CollectionTile, Cover, FollowButton, Wall } from '../components/cards';
import { ConnectDialog, ReportDialog } from '../components/dialogs';
import { Avatar, Button, ButtonLink, Confirm, Dialog, Empty, IconButton, Load, Page } from '../components/ui';
import { Tile } from '../components/Logo';

const ICONS = { founding: Star, front_row: Armchair, curator: Layers, interpreter: Brush, debut: Mic } satisfies Record<Badge, unknown>;
const TABS = { works: 'Works', interpretations: 'Interpretations', collections: 'Collections' } as const;
type Tab = keyof typeof TABS;

export function ProfilePage() {
  const { username = '' } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['profile', username, me?.id], queryFn: () => api.profile(username) });
  return <Page><Load q={q}>{(p) => <Detail key={p.id} p={p} />}</Load></Page>;
}

function Detail({ p }: { p: ProfileDetail }) {
  const { act } = useAct(), gate = useGate(), navigate = useNavigate(), { data: me } = useSession();
  const looks = !p.stageRoles.includes('performer'); // Here to look and collect, so sharing isn't the first thing to suggest.
  const [open, setOpen] = useState<'connect' | 'report' | 'block' | 'badges' | 'pin' | null>(null);
  const names = p.mutuals.slice(0, 3).map((m) => m.displayName).join(', '), extra = p.mutuals.length - 3;
  const close = () => setOpen(null);
  const roles: [0 | 1 | 3, string][] = [...(p.stageRoles.includes('performer') ? [[0, STAGE_ROLES.performer] as [0, string]] : []), ...(p.stageRoles.includes('audience') ? [[3, STAGE_ROLES.audience] as [3, string]] : []), ...(p.theatres.some((t) => t.role === 'director') && (p.isMe ? p.showTheatres : true) ? [[1, 'Director'] as [1, string]] : [])];
  const own = p.works.filter((w) => !w.interpretsId), answers = p.works.filter((w) => w.interpretsId), lists = { works: own, interpretations: answers, collections: p.collections };
  const [params, setParams] = useSearchParams(), tabs = (Object.keys(TABS) as Tab[]).filter((t) => p.isMe || lists[t].length > 0), wanted = params.get('show') as Tab;
  const tab = tabs.includes(wanted) ? wanted : tabs.find((t) => lists[t].length > 0) ?? (looks ? 'collections' : 'works');
  const pinnable = p.works.filter((w) => !w.hidden && !p.spotlight.some((s) => s.id === w.id));
  return (
    <>
      <header className="mb-12 grid gap-6 sm:grid-cols-[auto_1fr] sm:gap-9">
        <Avatar person={p} size={132} />
        <div>
          <h1 className="text-[38px] leading-tight font-semibold break-words">{p.displayName}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted"><span>@{p.username}</span>{p.role === 'organisation' && <span>Art organisation</span>}{p.city && <span>{p.city}</span>}</p>
          <ul aria-label="Roles" className="mt-4 flex flex-wrap gap-2">{roles.map(([letter, label]) => <li key={label} className="inline-flex items-center gap-2 rounded-full bg-surface py-1 pr-4 pl-1 font-medium"><Tile letter={letter} className="size-8 rounded-full" />{label}</li>)}</ul>
          {p.bio && <p className="mt-4 max-w-2xl text-xl break-words whitespace-pre-line">{p.bio}</p>}
          <p className="mt-3 max-w-2xl"><span className="text-muted">Loves </span>{[...p.disciplines, ...p.interests].slice(0, 9).join(', ').toLowerCase()}</p>
          {p.link && <a href={p.link} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex min-h-11 items-center break-all text-green underline">{p.link.replace(/^https?:\/\//, '')}</a>}
          {p.isMe && <p className="mt-2 text-muted">Only you see this: {plural(p.connectionCount, 'connection')}, {plural(p.followerCount, 'follower')}, {p.followingCount} following</p>}
          {p.mutuals.length > 0 && <p className="mt-1 text-green">You both know {names}{extra > 0 && ` and ${extra} more`}</p>}
          {!p.isMe && p.reasons[0] && <p className="mt-1 text-green">{p.reasons.slice(0, 2).join('. ')}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {p.isMe ? <><ButtonLink to="/settings" look="quiet">Edit profile</ButtonLink>{looks ? <ButtonLink to="/collections">Your collections</ButtonLink> : <ButtonLink to="/upload">Share a work</ButtonLink>}</> : <>
              <FollowButton person={p} source="profile" look="primary" />
              {p.connection === 'none' && <Button look="quiet" onClick={() => gate(() => setOpen('connect'))}>Connect</Button>}
              {p.connection === 'incoming' && <ButtonLink look="soft" to="/connections">Answer their request</ButtonLink>}
              {p.connection === 'outgoing' && <span className="px-3 text-muted">Request sent</span>}
              {p.connection === 'connected' && <ButtonLink look="quiet" to={`/messages/${p.username}`}><MessageCircle size={18} />Message</ButtonLink>}
              {p.connection === 'connected' && <span className="rounded-full bg-green-soft px-4 py-2 font-medium text-green-deep">Connected</span>}
              <Button look="bare" onClick={() => gate(() => setOpen('report'))}>Report</Button><Button look="bare" onClick={() => gate(() => setOpen('block'))}>Block</Button>
              {me?.isAdmin && <Button look="soft" onClick={() => act(() => api.setFounding(p.id, !p.isFounding), p.isFounding ? 'No longer a founding member.' : 'Now a founding member.')}>{p.isFounding ? 'Remove founding member' : 'Make founding member'}</Button>}</>}
          </div>
        </div>
      </header>
      {(p.spotlight.length > 0 || p.isMe) && <section className="mb-12">
        <div className="mb-4 flex min-h-11 items-center justify-between gap-3"><h2 className="text-[28px] leading-tight font-semibold">Spotlight</h2>{p.isMe && p.spotlight.length < 3 && <Button look="quiet" onClick={() => setOpen('pin')}><Pin size={18} />Pin a work</Button>}</div>
        {p.spotlight.length ? <div className="overflow-hidden rounded-2xl bg-ink p-4 text-white sm:p-6"><div className="rail grid sm:grid-cols-3 sm:gap-6">{p.spotlight.map((w) => <Pinned key={w.id} w={w} by={w.ownerId !== p.id} onRemove={p.isMe ? () => act(() => api.setPinned(w.id, false), 'Out of your spotlight.') : undefined} />)}</div></div>
          : <p className="max-w-2xl text-lg text-muted">Put up to three works at the top of your profile: your own, or ones by other people that you want everyone to see.</p>}
      </section>}
      {(p.badges.length > 0 || p.wins.length > 0 || p.isMe) && <section className="mb-12">
        <div className="mb-4 flex min-h-11 items-center justify-between gap-3"><h2 className="text-[28px] leading-tight font-semibold">Badges</h2><Button look="bare" className="-mr-3" onClick={() => setOpen('badges')}>How they’re earned</Button></div>
        {p.badges.length || p.wins.length ? <ul className="flex flex-wrap gap-2.5">
          {p.wins.map((w) => <li key={w.work.id} className="max-w-full"><Link to={`/w/${w.work.id}`} title={w.work.title} className="flex min-h-11 items-center gap-2 rounded-full bg-ink px-4 font-medium text-marigold"><Trophy size={18} className="shrink-0" /><span className="truncate">{w.votes !== null ? 'Audience’s choice' : 'Picked'}, {w.challenge.title}</span></Link></li>)}
          {p.badges.map((b) => { const Icon = ICONS[b]; return <li key={b} title={BADGES[b][1]} className="flex min-h-11 items-center gap-2 rounded-full bg-marigold px-4 font-medium"><Icon size={18} className="shrink-0" />{BADGES[b][0]}</li>; })}
        </ul> : <p className="text-lg text-muted">Your first one is close. Watching counts as much as making.</p>}
      </section>}
      {(p.theatres.length > 0) && <section className="mb-12">
        <h2 className="mb-4 text-[28px] leading-tight font-semibold">{p.isMe ? 'My theatres and clubs' : 'Theatres and clubs'}</h2>
        <ul className="flex flex-wrap gap-2.5">{p.theatres.map((t) => <li key={t.id} className="max-w-full"><Link to={`/theatres/${t.id}`} className="flex min-h-11 items-center gap-2 rounded-full bg-green-soft px-4 font-medium text-green-deep hover:bg-[#d5e2d9]"><span className="truncate">{t.name}</span>{t.role === 'director' && <span className="shrink-0 font-normal">Director</span>}</Link></li>)}</ul>
        {p.isMe && <p className="mt-3 flex flex-wrap items-center gap-x-3 text-muted">{p.showTheatres ? 'Shown on your profile.' : <span className="inline-flex items-center gap-1.5"><Lock size={16} />Only you see this section.</span>}<button type="button" className="min-h-11 underline" onClick={() => act(() => api.updateProfile({ showTheatres: !p.showTheatres }), p.showTheatres ? 'Hidden from your profile.' : 'Shown on your profile.')}>{p.showTheatres ? 'Hide it' : 'Show it to others'}</button></p>}
      </section>}
      {tabs.length > 0 && <div role="tablist" aria-label="What they share" className="mb-7 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setParams({ show: t }, { replace: true, preventScrollReset: true })} className={`min-h-12 shrink-0 border-b-[3px] px-3 font-medium sm:px-4 ${tab === t ? 'border-green text-green-deep' : 'border-transparent text-muted hover:text-ink'}`}>{TABS[t]} <span className="font-normal tabular-nums">{lists[t].length}</span></button>)}
      </div>}
      {!tabs.length ? <Empty title="Nothing shared yet">{looks ? 'Here to watch, and that counts.' : ''}</Empty>
        : tab === 'works' ? own.length ? <Wall key="works" works={own} wide /> : <Empty title="Share your first work">New members’ first works get their own place on everyone’s Home.<div className="mt-4"><ButtonLink to="/upload">Share a work</ButtonLink></div></Empty>
          : tab === 'interpretations' ? answers.length ? <Wall key="answers" works={answers} wide /> : <Empty title="Answer a work with your own">A poem for a photo, a dance for a song. Open any work and choose Interpret.<div className="mt-4"><ButtonLink to="/discover?tab=works">Find one to answer</ButtonLink></div></Empty>
            : p.collections.length ? <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{p.collections.map((c) => <CollectionTile key={c.id} c={c} showOwner={false} />)}</div>
              : <Empty title="Start your first collection">Gather the works you love and put them in order. It’s how people here get to know your taste.<div className="mt-4"><ButtonLink to="/discover?tab=works">Browse artworks</ButtonLink></div></Empty>}
      {open === 'badges' && <Dialog title="Badges" onClose={close}><ul className="space-y-4">
        <li className="flex gap-3"><Trophy size={22} className="mt-0.5 shrink-0 text-green" /><span><span className="block font-semibold">Challenge winner</span><span className="text-muted">Picked by the people running a challenge, or voted for by its audience</span></span></li>
        {(Object.keys(BADGES) as Badge[]).map((b) => { const Icon = ICONS[b]; return <li key={b} className="flex gap-3"><Icon size={22} className="mt-0.5 shrink-0 text-green" /><span className="min-w-0 flex-1"><span className="block font-semibold">{BADGES[b][0]}</span><span className="text-muted">{BADGES[b][1]}</span></span>{p.badges.includes(b) && <span className="self-center rounded-full bg-marigold px-3 py-0.5 text-[15px] font-medium">Earned</span>}</li>; })}
      </ul></Dialog>}
      {open === 'pin' && <Dialog title="Pin a work" onClose={close}>
        <p className="mb-4 text-muted">To pin someone else’s work, open it and press the pin beside Share.</p>
        {pinnable.length ? <ul className="grid grid-cols-3 gap-2">{pinnable.map((w) => <li key={w.id}><button type="button" aria-label={`Pin ${w.title}`} onClick={async () => { if (await act(async () => { await api.setPinned(w.id, true); return true; }, 'In your spotlight.')) close(); }} className="block aspect-square w-full overflow-hidden rounded-[4px] [&>*]:h-full [&>*]:object-cover"><Cover work={w} mini /></button></li>)}</ul>
          : <ButtonLink to="/discover?tab=works">Find a work you love</ButtonLink>}
      </Dialog>}
      {open === 'connect' && <ConnectDialog person={p} source="profile" onClose={close} />}
      {open === 'report' && <ReportDialog type="profile" id={p.id} what={p.displayName} onClose={close} />}
      {open === 'block' && <Confirm title={`Block ${p.displayName}?`} action="Block" onClose={close} onYes={async () => { track('block_user', {}); navigate('/', { replace: true }); await act(() => api.setBlocked(p.id, true), `${p.displayName} is blocked.`); }}>You won’t see each other’s work, comments or requests, and any connection ends. They aren’t told. You can undo this in <Link to="/settings" className="underline">Settings</Link>.</Confirm>}
    </>
  );
}

/** `by` credits the maker when it isn't the person whose profile this is. */
function Pinned({ w, by, onRemove }: { w: WorkCard; by: boolean; onRemove?: () => void }) {
  return (
    <article className="min-w-0">
      <Link to={`/w/${w.id}`} aria-label={`${w.title} by ${w.owner.displayName}`} className="block h-60 overflow-hidden rounded-[4px] text-ink sm:h-64 [&>*]:h-full [&>*]:object-cover"><Cover work={w} /></Link>
      <div className="mt-2 flex items-start gap-2"><div className="min-w-0 flex-1"><h3 className="truncate text-lg font-semibold"><Link to={`/w/${w.id}`}>{w.title}</Link></h3>
        <p className="truncate text-white/75">{by ? <>By <Link to={`/u/${w.owner.username}`} className="text-marigold underline underline-offset-2">{w.owner.displayName}</Link></> : w.discipline}</p></div>
        {onRemove && <IconButton label={`Take ${w.title} out of the spotlight`} className="-mr-2 hover:!bg-white/10" onClick={onRemove}><X size={19} /></IconButton>}</div>
    </article>
  );
}
