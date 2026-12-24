import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check as Tick, Plus } from 'lucide-react';
import { CONNECTION_REASONS, DISCIPLINES, REPORT_REASONS, type Challenge, type Collection, type ConnectionReason, type Profile, type ReportReason, type ReportTarget, type WorkCard } from '@kala/types';
import type { ChallengeFields } from '@kala/schemas';
import { track } from '@kala/analytics';
import { TIMES, api, at, day, plural, useAct, useSession } from '../lib/api';
import { Button, Check, Chip, Dialog, Field } from './ui';

/** A new one can belong to a theatre, whose members then curate it together. `theatreId` starts it there. */
export function CollectionForm({ initial, theatreId = '', submit, onSubmit }: { initial?: Collection; theatreId?: string; submit: string; onSubmit: (f: { title: string; description: string; isPublic: boolean; theatreId: string | null }) => void }) {
  const { data: me } = useSession(), { data: all } = useQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres(), enabled: !initial });
  const [where, setWhere] = useState(theatreId), mine = all?.filter((t) => t.role) ?? [], theatre = mine.find((t) => t.id === where), shared = initial ? !!initial.theatreId : !!where;
  const [f, set] = useState({ title: initial?.title ?? '', description: initial?.description ?? '', isPublic: initial?.isPublic ?? true });
  return (
    <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit({ ...f, theatreId: where || null }); }}>
      <Field label="Name">{(id) => <input id={id} className="field" autoFocus maxLength={80} placeholder="Things that sound like rain" value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} />}</Field>
      <Field label="What ties it together (optional)">{(id) => <textarea id={id} className="field" rows={2} maxLength={500} value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} />}</Field>
      {!initial && mine.length > 0 && <Field label="Who puts it together?">{(id) => <select id={id} className="field" value={where} onChange={(e) => setWhere(e.target.value)}><option value="">Only me</option>{mine.map((t) => <option key={t.id} value={t.id}>Everyone in {t.name}</option>)}</select>}</Field>}
      {shared ? theatre && <p className="rounded-xl bg-green-soft px-4 py-3">Every member can add works. {theatre.visibility === 'members' ? 'Only members can see it.' : 'Anyone can see it.'}</p> : <Check checked={f.isPublic} onChange={(isPublic) => set({ ...f, isPublic })}>Public. Anyone with the link can see it, and it helps KALA introduce you.</Check>}
      <Button type="submit" className="w-full">{submit}</Button>
    </form>
  );
}

export function CollectSheet({ work, onClose }: { work: WorkCard; onClose: () => void }) {
  const { act } = useAct();
  const [creating, setCreating] = useState(false);
  const { data } = useQuery({ queryKey: ['my-collections', work.id], queryFn: () => api.myCollections(work.id) });
  const blank = creating || data?.length === 0;
  return (
    <Dialog title={blank ? 'New collection' : 'Add to a collection'} onClose={onClose}>
      {blank ? (
        <CollectionForm submit={`Create and add “${work.title.length > 24 ? `${work.title.slice(0, 24)}…` : work.title}”`} onSubmit={async (f) => {
          const id = await act(() => api.createCollection(f, work.id), `Added to ${f.title}.`);
          if (id) { track('collection_create', { source: 'sheet' }); onClose(); }
        }} />
      ) : (
        <>
          <ul className="-mx-2">
            {data?.map((c) => (
              <li key={c.id}>
                <button type="button" aria-pressed={c.containsWork} onClick={() => { if (!c.containsWork) track('collection_add', {}); act(() => api.setInCollection(c.id, work.id, !c.containsWork), c.containsWork ? `Removed from ${c.title}.` : `Added to ${c.title}.`); }}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-canvas">
                  {c.covers[0] ? <img src={c.covers[0]} alt="" className="size-14 rounded-md object-cover" /> : <span className="size-14 rounded-md bg-green-soft" />}
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.title}</span><span className="text-muted">{c.theatre ? `With ${c.theatre.name}` : <>{plural(c.count, 'work')}{!c.isPublic && ', private'}</>}</span></span>
                  <span className={`flex size-8 items-center justify-center rounded-full ${c.containsWork ? 'bg-green text-white' : 'border border-[#cfc9bd]'}`}>{c.containsWork ? <Tick size={18} /> : <Plus size={18} />}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex justify-between gap-2"><Button look="soft" onClick={() => setCreating(true)}><Plus size={18} />New collection</Button><Button onClick={onClose}>Done</Button></div>
        </>
      )}
    </Dialog>
  );
}

/** `note` is a hello written for them. They can change every word before it goes. */
export function ConnectDialog({ person, source, reason: why = CONNECTION_REASONS[0], note: hello = '', onClose }: { person: Profile; source: string; reason?: ConnectionReason; note?: string; onClose: () => void }) {
  const { act } = useAct();
  const [reason, setReason] = useState<ConnectionReason>(why);
  const [note, setNote] = useState(hello);
  return (
    <Dialog title={`Connect with ${person.displayName}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const ok = await act(async () => { await api.requestConnection(person.id, { reason, note }); return true; }, 'Request sent.');
        if (ok) { track('connection_request_sent', { source, has_intro: !!note.trim() }); onClose(); }
      }}>
        <fieldset><legend className="mb-1 font-medium">Why are you reaching out?</legend>
          {CONNECTION_REASONS.map((r) => <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3"><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-green" />{r}</label>)}
        </fieldset>
        <Field label="A short note (optional)" hint={`${300 - note.length} characters left`}>{(id) => <textarea id={id} className="field" rows={hello ? 6 : 4} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Say what you noticed in their work." />}</Field>
        <Button type="submit" className="w-full">Send request</Button>
      </form>
    </Dialog>
  );
}

export function ReportDialog({ type, id, what, hint, onClose }: { type: ReportTarget; id: string; what: string; hint?: string; onClose: () => void }) {
  const { act } = useAct();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  return (
    <Dialog title={`Report ${what}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        if (!reason) return;
        const ok = await act(async () => { await api.report(type, id, { reason, note }); return true; }, 'Thank you. A person will review this.');
        if (ok) { track('report_submit', { reason, target_type: type }); onClose(); }
      }}>
        <p className="text-muted">Reports are private. The person you report isn’t told who sent it.{hint && ` ${hint}`}</p>
        <fieldset><legend className="sr-only">Reason</legend>
          {Object.entries(REPORT_REASONS).map(([k, label]) => <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3"><input type="radio" name="report" checked={reason === k} onChange={() => setReason(k as ReportReason)} className="size-5 accent-green" />{label}</label>)}
        </fieldset>
        <Field label="Anything that helps us check (optional)">{(fid) => <textarea id={fid} className="field" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <Button type="submit" className="w-full" disabled={!reason}>Send report</Button>
      </form>
    </Dialog>
  );
}

const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };

export function ChallengeForm({ initial, theatre, submit, onSubmit }: { initial?: Challenge; theatre?: { name: string } | null; submit: string; onSubmit: (f: ChallengeFields) => void }) {
  const [f, setF] = useState({
    title: initial?.title ?? '', brief: initial?.brief ?? '', disciplines: initial?.disciplines ?? [], openToAll: initial?.openToAll ?? false, minutes: initial?.minutes ?? null, needs: initial?.needs ?? '',
    first: day(initial ? new Date(initial.startsAt) : new Date()), last: day(initial ? new Date(initial.endsAt) : inDays(6)),
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ title: f.title, brief: f.brief, disciplines: f.disciplines, openToAll: f.openToAll, minutes: f.minutes, needs: f.needs, startsAt: at(f.first, '00:00:00'), endsAt: at(f.last, '23:59:59') }); }}>
      <Field label="Name">{(id) => <input id={id} className="field" autoFocus maxLength={80} placeholder="Hyderabad through your eyes" value={f.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
      <Field label="The prompt">{(id) => <textarea id={id} className="field" rows={4} maxLength={1000} value={f.brief} onChange={(e) => set({ brief: e.target.value })} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="First day">{(id) => <input id={id} type="date" required className="field" value={f.first} onChange={(e) => set({ first: e.target.value })} />}</Field>
        <Field label="Last day">{(id) => <input id={id} type="date" required className="field" min={f.first} value={f.last} onChange={(e) => set({ last: e.target.value })} />}</Field>
      </div>
      <Field label="How long does it take? (optional)">{(id) => <select id={id} className="field" value={f.minutes ?? ''} onChange={(e) => set({ minutes: e.target.value ? Number(e.target.value) : null })}><option value="">Don’t say</option>{TIMES.map(([m, label]) => <option key={m} value={m}>{label}</option>)}</select>}</Field>
      <Field label="What’s enough? (optional)" hint="The less people need, the easier it is to join in.">{(id) => <input id={id} className="field" maxLength={80} placeholder="A phone camera is enough" value={f.needs} onChange={(e) => set({ needs: e.target.value })} />}</Field>
      {theatre && <Check checked={f.openToAll} onChange={(openToAll) => set({ openToAll })}>Let people outside {theatre.name} take part, if they can see the theatre</Check>}
      <fieldset><legend className="font-medium">Art forms</legend><p className="mb-2 text-[15px] text-muted">Choose none to welcome all of them.</p>
        <div className="flex flex-wrap gap-2">{DISCIPLINES.map((d) => <Chip key={d} on={f.disciplines.includes(d)} onClick={() => set({ disciplines: f.disciplines.includes(d) ? f.disciplines.filter((x) => x !== d) : [...f.disciplines, d] })}>{d}</Chip>)}</div></fieldset>
      <Button type="submit" className="w-full">{submit}</Button>
    </form>
  );
}
