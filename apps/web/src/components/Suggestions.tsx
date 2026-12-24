import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import type { Suggestion } from '@kala/types';
import { firstName } from '@kala/business-logic';
import { track } from '@kala/analytics';
import { api, plural, useAct, useSession } from '../lib/api';
import { ConnectDialog } from './dialogs';
import { Avatar, Button, ButtonLink } from './ui';

/** Up to three people or theatres that fit, each one tap away. Nothing is shown when nobody fits. */
export function Suggestions({ title, className = 'mb-14' }: { title: string; className?: string }) {
  const { data: me } = useSession();
  const { data } = useQuery({ queryKey: ['suggestions', me?.id], queryFn: () => api.suggestions(), enabled: !!me });
  if (!data?.length) return null;
  return (
    <section className={className}>
      <h2 className="mb-5 text-[28px] leading-tight font-semibold">{title}</h2>
      <ul className="grid gap-5 md:grid-cols-[repeat(auto-fit,minmax(280px,1fr))]">{data.map((s) => <li key={s.kind === 'person' ? s.person.id : s.theatre.id} className="min-w-0"><Card s={s} /></li>)}</ul>
    </section>
  );
}

function Card({ s }: { s: Suggestion }) {
  const { act } = useAct(), [editing, setEditing] = useState(false), [busy, setBusy] = useState(false);
  const box = 'hang flex h-full flex-col rounded-2xl bg-surface p-5';
  if (s.kind === 'theatre') return (
    <article className={box}>
      <div className="flex items-center gap-3"><span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-ink text-marigold"><Users size={22} aria-hidden /></span><div className="min-w-0"><h3 className="truncate text-lg font-semibold"><Link to={`/theatres/${s.theatre.id}`}>{s.theatre.name}</Link></h3><p className="truncate text-green">{s.why}</p></div></div>
      <p className="mt-4 line-clamp-4 text-lg">{s.theatre.about || 'Come to perform or to watch.'}</p><p className="mt-1 text-muted">{plural(s.theatre.memberCount, 'member')}</p>
      <div className="mt-auto flex flex-wrap gap-2 pt-5"><Button disabled={busy} onClick={async () => { setBusy(true); if (await act(async () => { await api.joinTheatre(s.theatre.id); return true; }, `Welcome to ${s.theatre.name}.`)) track('theatre_join', { kind: s.theatre.kind, invited: false }); setBusy(false); }}>Join</Button><ButtonLink look="quiet" to={`/theatres/${s.theatre.id}`}>Look inside</ButtonLink></div>
    </article>
  );
  const { person: p } = s, first = firstName(p);
  return (
    <article className={box}>
      <div className="flex items-center gap-3"><Avatar person={p} size={48} /><div className="min-w-0"><h3 className="truncate text-lg font-semibold"><Link to={`/u/${p.username}`}>{p.displayName}</Link></h3><p className="truncate text-green">{s.why}</p></div></div>
      <p className="mt-4 rounded-2xl rounded-tl-sm bg-green-soft p-4 break-words">{s.hello}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
        <Button disabled={busy} onClick={async () => { setBusy(true); if (await act(async () => { await api.requestConnection(p.id, { reason: s.reason, note: s.hello }); return true; }, `Your hello is on its way to ${p.displayName}.`)) track('connection_request_sent', { source: 'suggestion', has_intro: true }); setBusy(false); }}>Say hello to {first}</Button>
        <Button look="quiet" onClick={() => setEditing(true)}>Change the words</Button>
        <button type="button" className="min-h-11 px-2 text-[15px] text-muted underline" onClick={() => act(() => api.notInterested(p.id), 'Someone else next time.')}>Not now</button>
      </div>
      {editing && <ConnectDialog person={p} source="suggestion" reason={s.reason} note={s.hello} onClose={() => setEditing(false)} />}
    </article>
  );
}
