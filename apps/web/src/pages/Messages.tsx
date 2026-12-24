import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Brush, Flag, Search, Send } from 'lucide-react';
import type { ConversationCard, Message, Profile } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, plural, useAct, useSession } from '../lib/api';
import { ReportDialog } from '../components/dialogs';
import { Avatar, Button, ButtonLink, Empty, IconButton, Load } from '../components/ui';

/** The inbox and the open conversation, side by side on a computer and one at a time on a phone. */
export function Messages() {
  const { username } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['conversations', me?.id], queryFn: () => api.conversations(), refetchInterval: 15_000 });
  return (
    <div className="mx-auto h-[calc(100dvh-131px-var(--demo-bar)-env(safe-area-inset-bottom))] max-w-[1200px] md:h-[calc(100dvh-65px-var(--demo-bar))] md:p-6">
      <div className="grid h-full grid-cols-1 overflow-hidden bg-surface md:grid-cols-[300px_1fr] md:rounded-2xl md:border md:border-line lg:grid-cols-[360px_1fr]">
        <aside aria-label="Conversations" className={`min-h-0 min-w-0 flex-col border-line bg-[#fbfaf7] md:flex md:border-r ${username ? 'hidden' : 'flex'}`}><Inbox cards={q.data} open={username} /></aside>
        <section aria-label="Conversation" className={`min-h-0 min-w-0 flex-col md:flex ${username ? 'flex' : 'hidden'}`}>
          {username ? <Thread key={`${me?.id}/${username}`} username={username} /> : <p className="m-auto max-w-xs p-8 text-center text-lg text-muted">Choose a conversation to read it here.</p>}
        </section>
      </div>
    </div>
  );
}

function Inbox({ cards, open }: { cards?: ConversationCard[]; open?: string }) {
  const [find, setFind] = useState('');
  const { data: badges } = useQuery({ queryKey: ['badges'], queryFn: () => api.badges() });
  const term = find.trim().toLocaleLowerCase();
  const shown = cards?.filter((c) => `${c.person.displayName} ${c.person.username}`.toLocaleLowerCase().includes(term));
  return (
    <>
      <header className="border-b border-line p-4">
        <h1 className="text-[26px] leading-tight font-semibold">Messages</h1>
        {!!cards?.length && <label className="relative mt-3 block"><span className="sr-only">Search people</span><Search size={18} aria-hidden className="absolute top-3.5 left-3.5 text-muted" /><input type="search" className="field !pl-10" placeholder="Search people" value={find} onChange={(e) => setFind(e.target.value)} /></label>}
      </header>
      {!!badges?.requests && <Link to="/connections" className="border-b border-line bg-marigold/35 px-4 py-3 font-medium hover:bg-marigold/50">{plural(badges.requests, 'person wants', 'people want')} to connect with you</Link>}
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {shown?.map((c) => (
          <li key={c.person.id} className="border-b border-line/70"><Link to={`/messages/${c.person.username}`} aria-current={c.person.username === open ? 'page' : undefined} className={`flex items-center gap-3 px-4 py-3.5 ${c.person.username === open ? 'bg-green-soft' : 'hover:bg-ink/4'}`}>
            <Avatar person={c.person} size={46} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2"><span className={`truncate ${c.unread ? 'font-bold' : 'font-semibold'}`}>{c.person.displayName}</span>{c.last && <span className="shrink-0 text-sm text-muted">{ago(c.last.createdAt)}</span>}</span>
              <span className={`block truncate ${c.unread ? 'font-medium' : 'text-muted'}`}>{c.last ? `${c.last.mine ? 'You: ' : ''}${c.last.body}` : 'Say hello'}</span>
            </span>
            {c.unread > 0 && <span aria-label={`${c.unread} new`} className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-green px-1.5 text-sm font-semibold text-white">{c.unread}</span>}
          </Link></li>
        ))}
        {shown && !shown.length && <li className="p-4">{cards!.length ? <p className="p-4 text-center text-muted">Nobody by that name.</p> : <Empty title="No conversations yet">You can write to people once you’re connected.<div className="mt-4"><ButtonLink to="/discover">Find people</ButtonLink></div></Empty>}</li>}
      </ul>
    </>
  );
}

const PAGE = 60;
const dayOf = (at: string) => new Date(at).toDateString();
function dayName(at: string) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : new Date(at).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
}

function Thread({ username }: { username: string }) {
  const client = useQueryClient(), { data: me } = useSession(), list = useRef<HTMLDivElement>(null);
  const [most, setMost] = useState(PAGE), [reporting, setReporting] = useState<Message | null>(null);
  const q = useQuery({ queryKey: ['conversation', me?.id, username, most], queryFn: () => api.conversation(username, most), refetchInterval: 5_000, staleTime: 0, placeholderData: (before) => before });
  const newest = q.data?.messages.at(-1), person = q.data?.person;
  // Open at the newest message, and follow new ones. Loading earlier ones leaves the view where it was.
  useEffect(() => { const l = list.current; if (l) l.scrollTop = l.scrollHeight; }, [newest?.id]);
  useEffect(() => {
    if (!person || !newest || newest.mine) return;
    api.markConversationRead(person.id).then(() => { client.invalidateQueries({ queryKey: ['badges'] }); client.invalidateQueries({ queryKey: ['conversations'] }); }, () => {});
  }, [person?.id, newest?.id, client]); // eslint-disable-line react-hooks/exhaustive-deps
  const earlier = () => { const l = list.current!, fromEnd = l.scrollHeight - l.scrollTop; setMost(most + PAGE); const wait = setInterval(() => { if (l.scrollHeight - l.scrollTop !== fromEnd) { l.scrollTop = l.scrollHeight - fromEnd; clearInterval(wait); } }, 30); setTimeout(() => clearInterval(wait), 3000); };
  const back = <Link to="/messages" aria-label="Back to all conversations" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-ink/5 md:hidden"><ArrowLeft size={22} /></Link>;
  if (!q.data) return <div className="p-4">{back}<Load q={q}>{() => null}</Load></div>;
  const { messages, canSend, hasMore } = q.data;
  return (
    <>
      <header className="flex items-center gap-2 border-b border-line px-2 py-2.5 md:px-5">
        {back}<Link to={`/u/${person!.username}`} className="flex min-w-0 items-center gap-3"><Avatar person={person!} size={42} /><span className="min-w-0"><span className="block truncate font-semibold">{person!.displayName}</span><span className="block truncate text-[15px] text-muted">{[person!.disciplines[0], person!.city].filter(Boolean).join(', ')}</span></span></Link>
        {canSend && <ButtonLink look="soft" to={`/upload?with=${person!.username}`} aria-label={`Share something you made with ${person!.displayName}`} className="ml-auto shrink-0 !px-4"><Brush size={18} /><span className="max-sm:hidden">Share a joint work</span></ButtonLink>}
      </header>
      <div ref={list} role="log" aria-label={`Messages with ${person!.displayName}`} tabIndex={0} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 md:px-6">
        {hasMore && <div className="mb-4 text-center"><Button look="quiet" onClick={earlier}>Show earlier messages</Button></div>}
        {!messages.length && <p className="mx-auto max-w-sm pt-10 text-center text-lg text-muted">{canSend ? `You’re connected with ${person!.displayName}. Say what you’d like to make, or what you liked in their work.` : 'No messages here.'}</p>}
        {messages.map((m, i) => {
          const before = messages[i - 1], newDay = !before || dayOf(before.createdAt) !== dayOf(m.createdAt), close = !newDay && before.mine === m.mine;
          return (
            <div key={m.id}>
              {newDay && <p className="my-4 text-center text-sm text-muted">{dayName(m.createdAt)}</p>}
              <div className={`group flex items-center gap-1 ${close ? 'mt-1' : 'mt-3'} ${m.mine ? 'justify-end' : ''}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 break-words whitespace-pre-line md:max-w-[70%] ${m.mine ? 'rounded-br-md bg-green text-white' : 'rounded-bl-md bg-[#f0eee8]'}`}>
                  <span className="sr-only">{m.mine ? 'You' : person!.displayName}: </span>{m.body}
                  <time dateTime={m.createdAt} className={`mt-0.5 block text-[13px] ${m.mine ? 'text-right text-white/75' : 'text-muted'}`}>{new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</time>
                </div>
                {!m.mine && <IconButton label="Report this message" className="text-muted md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100" onClick={() => setReporting(m)}><Flag size={16} /></IconButton>}
              </div>
            </div>
          );
        })}
      </div>
      {canSend ? <Compose to={person!} /> : <p className="border-t border-line p-5 text-center text-muted">You can write to each other when you’re connected. <Link to={`/u/${person!.username}`} className="text-green underline">See their profile</Link></p>}
      {reporting && <ReportDialog type="message" id={reporting.id} what="this message" hint="Moderators will see this one message, not the rest of your conversation. To stop hearing from someone, block them on their profile." onClose={() => setReporting(null)} />}
    </>
  );
}

function Compose({ to }: { to: Profile }) {
  const [body, setBody] = useState(''), [busy, setBusy] = useState(false), { act } = useAct();
  const send = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    if (await act(async () => { await api.sendMessage(to.id, body); return true; })) { track('message_send', {}); setBody(''); }
    setBusy(false);
  };
  return (
    <form className="flex items-end gap-2 border-t border-line p-3 md:px-5" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea aria-label={`Write to ${to.displayName}`} className="field max-h-40 resize-none [field-sizing:content]" rows={1} maxLength={2000} placeholder="Write a message" value={body} onChange={(e) => setBody(e.target.value)}
        // On a computer Enter sends and Shift+Enter starts a new line. A phone's Enter key always starts a new line.
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(); } }} />
      <Button type="submit" disabled={!body.trim() || busy} aria-label="Send" className="!px-4"><Send size={19} /><span className="hidden sm:inline">Send</span></Button>
    </form>
  );
}
