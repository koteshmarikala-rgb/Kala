import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ConnectionView, Feeling, NotificationView } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, plural, useAct, useSession } from '../lib/api';
import { Avatar, Button, ButtonLink, Empty, Load, Page, Title } from '../components/ui';
import { Suggestions } from '../components/Suggestions';
import { Section } from './Home';

const Person = ({ c, children }: { c: ConnectionView; children: ReactNode }) => (
  <li className="rounded-2xl border border-line bg-surface p-5">
    <div className="flex items-center gap-3"><Avatar person={c.person} size={48} /><div className="min-w-0"><Link to={`/u/${c.person.username}`} className="font-semibold">{c.person.displayName}</Link><p className="text-muted">{c.reason}, {ago(c.createdAt)}</p></div></div>
    {c.note && <p className="mt-4 text-lg break-words">{c.note}</p>}
    <div className="mt-4 flex flex-wrap gap-2">{children}</div>
  </li>
);

export function Connections() {
  const { data: me } = useSession(), { act } = useAct();
  const q = useQuery({ queryKey: ['connections', me?.id], queryFn: () => api.connections() });
  const answer = (c: ConnectionView, yes: boolean) => { if (yes) track('connection_request_accepted', {}); act(() => api.respondConnection(c.id, yes), yes ? `You’re connected with ${c.person.displayName}.` : 'Declined. They aren’t told.'); };
  return (
    <Page narrow>
      <Title>Connections</Title>
      <Load q={q}>{(d) => <>
        <Section title="Requests for you" show={d.incoming.length}><ul className="space-y-3">{d.incoming.map((c) => <Person key={c.id} c={c}><Button onClick={() => answer(c, true)}>Accept</Button><Button look="quiet" onClick={() => answer(c, false)}>Decline</Button></Person>)}</ul></Section>
        <Section title="Waiting for an answer" show={d.outgoing.length}><ul className="space-y-3">{d.outgoing.map((c) => <Person key={c.id} c={c}><Button look="quiet" onClick={() => act(() => api.removeConnection(c.id), 'Request withdrawn.')}>Withdraw</Button></Person>)}</ul></Section>
        <Section title={plural(d.connected.length, 'connection')} show={d.connected.length}><ul className="space-y-3">{d.connected.map((c) => <Person key={c.id} c={{ ...c, note: '' }}><ButtonLink look="soft" to={`/messages/${c.person.username}`}>Message</ButtonLink><ButtonLink look="quiet" to={`/u/${c.person.username}`}>See their work</ButtonLink><Button look="bare" onClick={() => act(() => api.removeConnection(c.id), 'Connection ended.')}>End connection</Button></Person>)}</ul></Section>
        {!d.incoming.length && !d.outgoing.length && !d.connected.length && <Empty title="No connections yet">Connect with people you meet on Discover.<div className="mt-4"><ButtonLink to="/discover">Discover people</ButtonLink></div></Empty>}
        <Suggestions title="People and places that fit you" className="mt-12" />
      </>}</Load>
    </Page>
  );
}

const FELT: Record<Feeling, string> = { moved: 'moved them', smile: 'made them smile', calm: 'calmed them', think: 'made them think', create: 'makes them want to create' };

export function sentence(n: NotificationView): { text: ReactNode; to: string } {
  const who = [...new Set(n.actors.map((a) => a.displayName))];
  const names = who.length <= 2 ? who.join(' and ') : `${who[0]} and ${who.length - 1} others`;
  const work = n.work ? `/w/${n.work.id}` : '/', first = n.actors[0] ? `/u/${n.actors[0].username}` : '/';
  const b = <strong>{names}</strong>, t = <>“{n.work?.title}”</>;
  switch (n.kind) {
    case 'follow': return { text: <>{b} followed you</>, to: first };
    case 'like': { const felt = n.actors.length === 1 && FELT[n.text as Feeling]; return { text: felt ? <>{b} says {t} {felt}</> : <>{b} liked {t}</>, to: work }; }
    case 'collect': return { text: <>{b} added {t} to a collection</>, to: work };
    case 'comment': if (n.actors.length === 1 && n.actors[0]!.id === n.work?.ownerId) return { text: <>{b} answered you: {n.text}. It’s about {t}</>, to: work };
      return { text: <>{b} commented on {t}: {n.text}</>, to: work };
    case 'interpretation': return { text: <>{b} interpreted “{n.text}” with {t}</>, to: work };
    case 'picked': return { text: <><strong>{n.text}</strong> picked {t}</>, to: work };
    case 'connection_request': return { text: <>{b} would like to connect: {n.text}</>, to: '/connections' };
    case 'connection_accepted': return { text: <>You’re now connected with {b}</>, to: first };
    case 'maker_request': return { text: <>{b} asked you to put your name on {t}</>, to: work };
    case 'maker_accepted': return { text: <>{b} put their name on {t} with you</>, to: work };
    case 'showcase': return { text: <>{b} put {t} in a showcase: <strong>{n.text}</strong></>, to: work };
    case 'content_hidden': return { text: n.text, to: work };
    case 'report_outcome': return { text: n.text, to: '/legal/guidelines' };
  }
}

export function Notifications() {
  const { data: me } = useSession(), client = useQueryClient(), marked = useRef(false);
  const q = useQuery({ queryKey: ['notifications', me?.id], queryFn: () => api.notifications(), staleTime: 0 });
  // Clears the badge once the list has been seen, and keeps the "new" tint until the next visit.
  useEffect(() => { if (q.data && !marked.current) { marked.current = true; api.markNotificationsRead().then(() => client.invalidateQueries({ queryKey: ['badges'] })); } }, [q.data, client]);
  return (
    <Page narrow>
      <Title>Notifications</Title>
      <Load q={q}>{(ns) => ns.length ? <ul className="space-y-2">{ns.map((n) => { const s = sentence(n); return (
        <li key={n.id}><Link to={s.to} onClick={() => track('notification_open', { type: n.kind })} className={`flex items-center gap-4 rounded-2xl p-4 ${n.read ? 'hover:bg-surface' : 'bg-green-soft'}`}>
          {n.actors[0] && <Avatar person={n.actors[0]} size={44} />}<span className="min-w-0 flex-1 break-words"><span className="line-clamp-3">{s.text}</span><span className="text-[15px] text-muted">{ago(n.createdAt)}</span></span>
          {n.work?.thumbUrl && <img src={n.work.thumbUrl} alt="" className="size-14 shrink-0 rounded-[4px] object-cover" />}
        </Link></li>); })}</ul> : <Empty title="Nothing new">When someone responds to you or your work, you’ll see it here.</Empty>}</Load>
      <p className="mt-6 text-center"><Link to="/settings" className="text-green underline">Choose what you’re told about</Link></p>
    </Page>
  );
}
