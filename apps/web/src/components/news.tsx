import { useState } from 'react';
import { Link } from 'react-router';
import { ExternalLink, Newspaper, Theater, Trash2 } from 'lucide-react';
import type { Happening, Update } from '@kala/types';
import type { UpdateFields } from '@kala/schemas';
import { ago, api, useAct } from '../lib/api';
import { Avatar, Button, Dialog, Field, IconButton } from './ui';
import { Cover } from './cards';
import { Tile } from './Logo';

const site = (link: string) => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return link; } };
const Remove = ({ u }: { u: Update }) => {
  const { act } = useAct();
  return <IconButton label="Remove this post" className="-my-1.5 text-muted" onClick={() => act(() => api.deleteUpdate(u.id), 'Removed.')}><Trash2 size={18} /></IconButton>;
};

/** Announcements. `inside` leaves out the name of the theatre they're from. */
export const Updates = ({ updates, inside }: { updates: Update[]; inside?: boolean }) => (
  <ul className="divide-y divide-line">{updates.map((u) => (
    <li key={u.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
      {u.theatre ? <Avatar person={u.author} size={44} /> : <Tile letter={1} className="size-11 shrink-0 rounded-xl" />}
      <div className="min-w-0 flex-1">
        <p className="text-[15px] text-muted">{u.theatre && !inside ? <Link to={`/theatres/${u.theatre.id}`} className="font-semibold text-ink hover:underline">{u.theatre.name}</Link> : <span className="font-semibold text-ink">{u.theatre ? u.author.displayName : 'KALA'}</span>}, {ago(u.createdAt)}</p>
        <p className="mt-1 text-lg leading-snug break-words whitespace-pre-line">{u.body}</p>
        {u.link && <a href={u.link} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex min-h-11 max-w-full items-center gap-1.5 text-green underline"><span className="truncate">{site(u.link)}</span><ExternalLink size={16} className="shrink-0" /></a>}
      </div>
      {u.canDelete && <Remove u={u} />}
    </li>))}
  </ul>
);

/** Stories on other websites, chosen by KALA's moderators: a headline, where it's from, and a link. */
export const ArtsNews = ({ news }: { news: Update[] }) => (
  <ul className="rail grid gap-4 md:grid-cols-3">{news.map((n) => (
    <li key={n.id} className="relative flex">
      <a href={n.link} target="_blank" rel="noopener noreferrer nofollow" className="hang flex w-full flex-col rounded-2xl bg-surface p-5">
        <span className="flex items-center gap-2 text-[15px] text-muted"><Newspaper size={17} className="shrink-0" /><span className="truncate">{site(n.link)}</span></span>
        <span className="mt-2 text-xl leading-snug font-semibold break-words">{n.body}</span>
        <span className="mt-auto flex items-center gap-1.5 pt-4 text-[15px] text-muted">{ago(n.createdAt)}<ExternalLink size={15} aria-label="Opens another website" /></span>
      </a>
      {n.canDelete && <span className="absolute right-2 bottom-3"><Remove u={n} /></span>}
    </li>))}
  </ul>
);

function told(h: Happening, inside: boolean) {
  const who = h.person && <strong className="font-semibold">{h.person.displayName}</strong>, at = !inside && h.theatre ? <> at {h.theatre.name}</> : null;
  switch (h.kind) {
    case 'work': return { to: `/w/${h.work?.id}`, text: <>{who} shared “{h.work?.title}”{at}</> };
    case 'interpretation': return { to: `/w/${h.work?.id}`, text: <>{who} answered {h.work?.interprets ? <>“{h.work.interprets.title}”</> : 'a work'} with “{h.work?.title}”{at}</> };
    case 'challenge': return { to: `/challenges/${h.challenge?.id}`, text: <>New challenge{at}: <strong className="font-semibold">{h.challenge?.title}</strong></> };
    case 'joined': return { to: `/u/${h.person?.username}`, text: <>{who} joined{!inside && h.theatre ? ` ${h.theatre.name}` : ''}</> };
    case 'theatre': return { to: `/theatres/${h.theatre?.id}`, text: <><strong className="font-semibold">{h.theatre?.name}</strong> opened</> };
  }
}
export const Happened = ({ items, inside = false }: { items: Happening[]; inside?: boolean }) => (
  <ul className="-mx-3">{items.map((h) => { const { to, text } = told(h, inside); return (
    <li key={h.id}><Link to={to} className="flex items-center gap-3.5 rounded-xl px-3 py-2.5 hover:bg-ink/5">
      {h.person ? <Avatar person={h.person} size={40} /> : <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-marigold"><Theater size={20} /></span>}
      <span className="min-w-0 flex-1"><span className="line-clamp-2 leading-snug break-words">{text}</span><span className="text-[15px] text-muted">{ago(h.at)}</span></span>
      {h.work && <span className="size-14 shrink-0 overflow-hidden rounded-[4px] [&>*]:h-full [&>*]:object-cover"><Cover work={h.work} mini /></span>}
    </Link></li>); })}
  </ul>
);

/** Directors write to their theatre. Moderators write as KALA, or point to a story elsewhere. */
export function PostUpdate({ kind, theatre, onClose }: { kind: UpdateFields['kind']; theatre?: { id: string; name: string }; onClose: () => void }) {
  const { act } = useAct(), [body, setBody] = useState(''), [link, setLink] = useState(''), news = kind === 'news';
  return (
    <Dialog title={news ? 'Share arts news' : theatre ? `News for ${theatre.name}` : 'News from KALA'} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act(async () => { await api.postUpdate({ kind, body, link: link.trim() }, theatre?.id); return true; }, 'Posted.')) onClose(); }}>
        {news && <Field label="Link to the story">{(id) => <input id={id} type="url" required autoFocus className="field" maxLength={500} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />}</Field>}
        {news ? <Field label="Headline" hint="Write it in a few words of your own. Readers go to the website for the rest.">{(id) => <input id={id} required className="field" maxLength={200} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
          : <Field label="What’s the news?" hint={theatre ? 'A meeting, a show, a thank-you. Members see it on their homepage.' : 'Every member sees it on their homepage.'}>{(id) => <textarea id={id} required autoFocus rows={5} className="field" maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>}
        {!news && <Field label="Link (optional)">{(id) => <input id={id} type="url" className="field" maxLength={500} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />}</Field>}
        <Button type="submit" className="w-full" disabled={!body.trim()}>Post</Button>
      </form>
    </Dialog>
  );
}
