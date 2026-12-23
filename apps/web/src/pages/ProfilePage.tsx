import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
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
  const { act } = useAct(), gate = useGate(), navigate = useNavigate();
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
          {p.mutuals.length > 0 && <p className="mt-1 text-green">You both know {names}{extra > 0 && ` and ${extra} more`}</p>}
          {!p.isMe && p.reasons[0] && <p className="mt-1 text-green">{p.reasons.slice(0, 2).join('. ')}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {p.isMe ? <><ButtonLink to="/settings" look="quiet">Edit profile</ButtonLink><ButtonLink to="/upload">Share a work</ButtonLink></> : <>
              <FollowButton person={p} source="profile" look="primary" />
              {p.connection === 'none' && <Button look="quiet" onClick={() => gate(() => setOpen('connect'))}>Connect</Button>}
              {p.connection === 'incoming' && <ButtonLink look="soft" to="/connections">Answer their request</ButtonLink>}
              {p.connection === 'outgoing' && <span className="px-3 text-muted">Request sent</span>}
              {p.connection === 'connected' && <span className="rounded-full bg-green-soft px-4 py-2 font-medium text-green-deep">Connected</span>}
              <Button look="bare" onClick={() => gate(() => setOpen('report'))}>Report</Button><Button look="bare" onClick={() => gate(() => setOpen('block'))}>Block</Button></>}
          </div>
        </div>
      </header>
      {!p.works.length && !p.collections.length && <Empty title={p.isMe ? 'Share your first work' : 'Nothing shared yet'}>{p.isMe && 'New artists’ first works get their own place on everyone’s Home.'}</Empty>}
      <Section title="Works" show={p.works.length}><Wall works={p.works} /></Section>
      <Section title="Collections" show={p.collections.length}><div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{p.collections.map((c) => <CollectionTile key={c.id} c={c} showOwner={false} />)}</div></Section>
      {open === 'connect' && <ConnectDialog person={p} source="profile" onClose={close} />}
      {open === 'report' && <ReportDialog type="profile" id={p.id} what={p.displayName} onClose={close} />}
      {open === 'block' && <Confirm title={`Block ${p.displayName}?`} action="Block" onClose={close} onYes={async () => { track('block_user', {}); navigate('/', { replace: true }); await act(() => api.setBlocked(p.id, true), `${p.displayName} is blocked.`); }}>You won’t see each other’s work, comments or requests, and any connection ends. They aren’t told. You can undo this in <Link to="/settings" className="underline">Settings</Link>.</Confirm>}
    </>
  );
}
