import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, Trophy } from 'lucide-react';
import { ROLES, type ProfileDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useGate, useSession } from '../lib/api';
import { CollectionTile, FollowButton, Wall } from '../components/cards';
import { ConnectDialog, ReportDialog } from '../components/dialogs';
import { Avatar, Button, ButtonLink, Confirm, Empty, Founding, Load, Page } from '../components/ui';
import { Section } from './Home';

export function ProfilePage() {
  const { username = '' } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['profile', username, me?.id], queryFn: () => api.profile(username) });
  return <Page><Load q={q}>{(p) => <Detail key={p.id} p={p} />}</Load></Page>;
}

function Detail({ p }: { p: ProfileDetail }) {
  const { act } = useAct(), gate = useGate(), navigate = useNavigate(), { data: me } = useSession();
  const looks = p.role === 'enthusiast'; // Here to look and collect, so sharing isn't the first thing to suggest.
  const [open, setOpen] = useState<'connect' | 'report' | 'block' | null>(null);
  const names = p.mutuals.slice(0, 3).map((m) => m.displayName).join(', '), extra = p.mutuals.length - 3;
  const close = () => setOpen(null);
  return (
    <>
      <header className="mb-12 grid gap-6 sm:grid-cols-[auto_1fr] sm:gap-9">
        <Avatar person={p} size={132} />
        <div>
          <h1 className="text-[38px] leading-tight font-semibold break-words">{p.displayName}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted"><span>@{p.username}</span><span>{[ROLES[p.role], p.city].filter(Boolean).join(', ')}</span>{p.isFounding && <Founding />}</p>
          {p.bio && <p className="mt-4 max-w-2xl text-lg whitespace-pre-line">{p.bio}</p>}
          {p.link && <a href={p.link} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex min-h-11 items-center break-all text-green underline">{p.link.replace(/^https?:\/\//, '')}</a>}
          <p className="mt-3 max-w-2xl text-muted">{[...p.disciplines, ...p.interests].join(', ')}</p>
          <p className="mt-4 flex flex-wrap gap-x-5"><span>{plural(p.connectionCount, 'connection')}</span><span>{plural(p.followerCount, 'follower')}</span><span>{p.followingCount} following</span></p>
          {p.theatres.length > 0 && <p className="mt-1">Member of {p.theatres.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link to={`/theatres/${c.id}`} className="font-medium text-green underline underline-offset-4">{c.name}</Link></span>)}</p>}
          {p.wins.length > 0 && <ul aria-label="Challenge badges" className="mt-3 flex flex-wrap gap-2">{p.wins.map((w) => <li key={w.work.id}><Link to={`/w/${w.work.id}`} title={w.work.title} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink px-3 text-[15px] font-medium text-marigold"><Trophy size={15} className="shrink-0" />{w.votes !== null ? 'Audience’s choice' : 'Picked'}, {w.challenge.title}</Link></li>)}</ul>}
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
              {me?.isAdmin && <Button look="soft" onClick={() => act(() => api.setFounding(p.id, !p.isFounding), p.isFounding ? 'No longer a founding creator.' : 'Now a founding creator.')}>{p.isFounding ? 'Remove founding creator' : 'Make founding creator'}</Button>}</>}
          </div>
        </div>
      </header>
      {!p.works.length && !p.collections.length && <Empty title={!p.isMe ? 'Nothing shared yet' : looks ? 'Start your first collection' : 'Share your first work'}>{p.isMe && (looks ? <>Gather the works you love and put them in order. It’s how people here get to know your taste.<div className="mt-4"><ButtonLink to="/discover?tab=works">Browse artworks</ButtonLink></div></> : 'New members’ first works get their own place on everyone’s Home.')}</Empty>}
      <Section title="Works" show={p.works.length}><Wall works={p.works} /></Section>
      <Section title="Collections" show={p.collections.length}><div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{p.collections.map((c) => <CollectionTile key={c.id} c={c} showOwner={false} />)}</div></Section>
      {open === 'connect' && <ConnectDialog person={p} source="profile" onClose={close} />}
      {open === 'report' && <ReportDialog type="profile" id={p.id} what={p.displayName} onClose={close} />}
      {open === 'block' && <Confirm title={`Block ${p.displayName}?`} action="Block" onClose={close} onYes={async () => { track('block_user', {}); navigate('/', { replace: true }); await act(() => api.setBlocked(p.id, true), `${p.displayName} is blocked.`); }}>You won’t see each other’s work, comments or requests, and any connection ends. They aren’t told. You can undo this in <Link to="/settings" className="underline">Settings</Link>.</Confirm>}
    </>
  );
}
