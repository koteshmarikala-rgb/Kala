import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowUp, X } from 'lucide-react';
import type { CollectionDetail, Profile, ShowcaseCard, ShowcaseDetail, WorkCard, WorkDetail } from '@kala/types';
import type { ShowcaseFields } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, at, day, plural, useAct, useSession } from '../lib/api';
import { Cover } from './cards';
import { Avatar, Button, ButtonLink, Dialog, Field, IconButton } from './ui';

/** Everyone a work is by, each linked to their profile. */
export const Names = ({ w, className = 'hover:text-ink' }: { w: WorkCard; className?: string }) => {
  const all = [w.owner, ...w.makers];
  return <>{all.map((p, i) => <Fragment key={p.id}>{i > 0 && (i === all.length - 1 ? ' and ' : ', ')}<Link to={`/u/${p.username}`} className={className}>{p.displayName}</Link></Fragment>)}</>;
};

/** Works as small pictures to choose from. */
export const PickGrid = ({ works, isOn, onPick }: { works: WorkCard[]; isOn: (w: WorkCard) => boolean; onPick: (w: WorkCard) => void }) => (
  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{works.map((w) => <li key={w.id}><button type="button" aria-pressed={isOn(w)} aria-label={`${w.title} by ${w.owner.displayName}`} title={w.title} onClick={() => onPick(w)} className="block aspect-square w-full overflow-hidden rounded-[4px] aria-pressed:outline-3 aria-pressed:outline-green [&>*]:h-full [&>*]:object-cover"><Cover work={w} mini /></button></li>)}</ul>
);

/** For the owner: whose names are on a work, and asking someone to add theirs. */
export function MakersDialog({ w, onClose }: { w: WorkDetail; onClose: () => void }) {
  const { act } = useAct(), { data: me } = useSession();
  const { data: c } = useQuery({ queryKey: ['connections', me?.id], queryFn: () => api.connections() });
  const there = new Set([...w.makers, ...w.asked].map((p) => p.id)), free = c?.connected.map((x) => x.person).filter((p) => !there.has(p.id)) ?? [], full = there.size >= 5;
  const row = (p: Profile, note: string, label: string, run: () => void, quiet?: boolean) => (
    <li key={p.id} className="flex items-center gap-3 py-2"><Avatar person={p} size={44} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.displayName}</span>{note && <span className="block text-muted">{note}</span>}</span><Button look={quiet ? 'quiet' : 'soft'} aria-label={`${label}: ${p.displayName}`} onClick={run}>{label}</Button></li>);
  return (
    <Dialog title="Who made this with you?" onClose={onClose}>
      <p className="mb-3 text-muted">Their name goes beside yours, and the work shows on their profile too. They’re asked first. Only you can edit or delete it.</p>
      <ul>
        {w.makers.map((p) => row(p, 'Made it with you', 'Remove', () => act(() => api.removeMaker(w.id, p.id), 'Removed.'), true))}
        {w.asked.map((p) => row(p, 'Asked, waiting for an answer', 'Take back', () => act(() => api.removeMaker(w.id, p.id), 'Taken back.'), true))}
        {!full && free.map((p) => row(p, '', 'Ask', async () => { if (await act(async () => { await api.askMaker(w.id, p.id); return true; }, `${p.displayName} is asked.`)) track('maker_ask', { from: 'work' }); }))}
      </ul>
      {c && !free.length && !there.size && <p className="rounded-xl bg-green-soft p-4">You can ask people you’re connected with. <Link to="/connections" className="font-medium text-green underline">Find someone to connect with</Link></p>}
      {full && <p className="mt-3 text-muted">A work can carry six names at most.</p>}
    </Dialog>
  );
}

/** Puts works from the theatre into a collection it curates. */
export function AddWorks({ c, onClose }: { c: CollectionDetail; onClose: () => void }) {
  const { act } = useAct(), { data: me } = useSession();
  const { data: t } = useQuery({ queryKey: ['theatre', c.theatreId, me?.id], queryFn: () => api.theatre(c.theatreId!) });
  const inside = new Set(c.works.map((w) => w.id)), left = t?.works.filter((w) => !inside.has(w.id)) ?? [];
  return (
    <Dialog title="Add a work" onClose={onClose} wide>
      {t && (left.length ? <><p className="mb-4 text-muted">On stage at {t.name}. Tap one to add it.</p><PickGrid works={left} isOn={() => false} onPick={(w) => { track('collection_add', {}); act(() => api.setInCollection(c.id, w.id, true), `Added ${w.title}.`); }} /></>
        : <p className="text-muted">Everything on stage here is already in this collection.</p>)}
      <p className="mt-5 text-muted">You can add any other work too: open it and choose Collect.</p>
      <div className="mt-4 flex flex-wrap justify-between gap-2"><ButtonLink to="/discover?tab=works" look="quiet">Find other works</ButtonLink><Button onClick={onClose}>Done</Button></div>
    </Dialog>
  );
}

const dateOf = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
export const showDates = (s: ShowcaseCard) => s.state === 'planned' ? `Opens ${dateOf(s.opensAt)}` : !s.closesAt ? 'Open now' : s.state === 'past' ? `Closed ${dateOf(s.closesAt)}` : `Open until ${dateOf(s.closesAt)}`;

export const ShowcaseTile = ({ s, inside }: { s: ShowcaseCard; inside?: boolean }) => (
  <Link to={`/showcases/${s.id}`} className="hang flex h-full flex-col overflow-hidden rounded-2xl bg-ink text-white transition-transform duration-200 hover:-translate-y-1">
    {s.covers.length > 0 && <span className="grid h-52 auto-cols-fr grid-flow-col gap-0.5 sm:h-64">{s.covers.map((u, i) => <img key={i} src={u} alt="" loading="lazy" className="h-52 w-full object-cover sm:h-64" />)}</span>}
    <span className="flex flex-1 flex-col p-5 sm:p-7"><span className="text-marigold">{showDates(s)}</span><span className="mt-1 text-[28px] leading-tight font-semibold break-words">{s.title}</span>
      {s.statement && <span className="mt-2 line-clamp-2 text-white/85">{s.statement}</span>}<span className="mt-auto pt-4 text-white/75">{plural(s.count, 'work')}{s.theatre && !inside && `, at ${s.theatre.name}`}</span></span>
  </Link>
);

/** `works` are offered beside the theatre's own. `chosen` starts it off, for making one out of a collection. */
export function ShowcaseForm({ theatreId, initial, works = [], chosen = [], title = '', onClose, onSaved }: { theatreId: string; initial?: ShowcaseDetail; works?: WorkCard[]; chosen?: WorkCard[]; title?: string; onClose: () => void; onSaved: (id: string) => void }) {
  const { act } = useAct(), { data: me } = useSession(), [busy, setBusy] = useState(false);
  const { data: t } = useQuery({ queryKey: ['theatre', theatreId, me?.id], queryFn: () => api.theatre(theatreId) });
  const [f, setF] = useState({ title: initial?.title ?? title, statement: initial?.statement ?? '', first: day(initial ? new Date(initial.opensAt) : new Date()), last: initial?.closesAt ? day(new Date(initial.closesAt)) : '' });
  const [rooms, setRooms] = useState(() => initial?.rooms.map(({ work, label }) => ({ work, label })) ?? chosen.slice(0, 40).map((work) => ({ work, label: '' })));
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const offered = [...new Map([...rooms.map((r) => r.work), ...works, ...(t?.works ?? [])].map((w) => [w.id, w])).values()].filter((w) => !rooms.some((r) => r.work.id === w.id));
  const save = async () => {
    const fields: ShowcaseFields = { title: f.title, statement: f.statement, opensAt: at(f.first, '00:00:00'), closesAt: f.last ? at(f.last, '23:59:59') : null, rooms: rooms.map((r) => ({ workId: r.work.id, label: r.label })) };
    setBusy(true);
    const id = await act(() => api.saveShowcase(theatreId, fields, initial?.id), initial ? 'Saved.' : 'Your showcase is ready. The artists are told.');
    setBusy(false);
    if (id) { if (!initial) track('showcase_create', { works: rooms.length }); onSaved(id); }
  };
  return (
    <Dialog title={initial ? 'Edit showcase' : 'New showcase'} onClose={onClose} wide>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Name">{(id) => <input id={id} className="field" maxLength={80} placeholder="One rain, many hands" value={f.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
        <Field label="Introduction (optional)" hint="The first thing people read as they walk in.">{(id) => <textarea id={id} className="field" rows={3} maxLength={1000} value={f.statement} onChange={(e) => set({ statement: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First day">{(id) => <input id={id} type="date" required className="field" value={f.first} onChange={(e) => set({ first: e.target.value })} />}</Field>
          <Field label="Last day (optional)">{(id) => <input id={id} type="date" className="field" min={f.first} value={f.last} onChange={(e) => set({ last: e.target.value })} />}</Field>
        </div>
        <section><h3 className="font-medium">{rooms.length ? 'In this order' : 'Choose the works'}</h3>
          <ol className="mt-2 space-y-3">{rooms.map(({ work: w, label }, i) => (
            <li key={w.id} className="flex gap-3 rounded-xl border border-line p-2.5">
              <span className="block size-20 shrink-0 overflow-hidden rounded-[4px] [&>*]:h-full [&>*]:object-cover"><Cover work={w} mini /></span>
              <div className="min-w-0 flex-1"><div className="flex items-center"><p className="min-w-0 flex-1 truncate font-semibold">{i + 1}. {w.title}</p>
                <IconButton label={`Move ${w.title} up`} disabled={!i} onClick={() => setRooms((r) => { const n = [...r]; n.splice(i - 1, 0, ...n.splice(i, 1)); return n; })}><ArrowUp size={18} /></IconButton>
                <IconButton label={`Take out ${w.title}`} onClick={() => setRooms((r) => r.filter((x) => x.work.id !== w.id))}><X size={18} /></IconButton></div>
                <input aria-label={`Words beside ${w.title}`} className="field" maxLength={300} placeholder="Words on the wall beside it (optional)" value={label} onChange={(e) => setRooms((r) => r.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)))} /></div>
            </li>))}</ol>
          {offered.length > 0 && <><p className="mt-4 mb-2 text-muted">{rooms.length ? 'Tap to add more' : 'Tap them in the order people should see them'}</p><PickGrid works={offered} isOn={() => false} onPick={(work) => setRooms((r) => [...r, { work, label: '' }])} /></>}
        </section>
        <Button type="submit" className="w-full" disabled={busy || !rooms.length || !f.title.trim()}>{initial ? 'Save changes' : f.first > day(new Date()) ? 'Save. It opens by itself' : 'Open the showcase'}</Button>
      </form>
    </Dialog>
  );
}
