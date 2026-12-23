import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check as Tick, Plus } from 'lucide-react';
import { CONNECTION_REASONS, REPORT_REASONS, type Collection, type ConnectionReason, type Profile, type ReportReason, type ReportTarget, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct } from '../lib/api';
import { Button, Check, Dialog, Field } from './ui';

export function CollectionForm({ initial, submit, onSubmit }: { initial?: Collection; submit: string; onSubmit: (f: { title: string; description: string; isPublic: boolean }) => void }) {
  const [f, set] = useState({ title: initial?.title ?? '', description: initial?.description ?? '', isPublic: initial?.isPublic ?? true });
  return (
    <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(f); }}>
      <Field label="Name">{(id) => <input id={id} className="field" autoFocus maxLength={80} placeholder="Things that sound like rain" value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} />}</Field>
      <Field label="What ties it together (optional)">{(id) => <textarea id={id} className="field" rows={2} maxLength={500} value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} />}</Field>
      <Check checked={f.isPublic} onChange={(isPublic) => set({ ...f, isPublic })}>Public. Anyone with the link can see it, and it helps KALA introduce you.</Check>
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
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.title}</span><span className="text-muted">{plural(c.count, 'work')}{!c.isPublic && ', private'}</span></span>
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

export function ConnectDialog({ person, source, onClose }: { person: Profile; source: string; onClose: () => void }) {
  const { act } = useAct();
  const [reason, setReason] = useState<ConnectionReason>(CONNECTION_REASONS[0]);
  const [note, setNote] = useState('');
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
        <Field label="A short note (optional)" hint={`${300 - note.length} characters left`}>{(id) => <textarea id={id} className="field" rows={4} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Say what you noticed in their work." />}</Field>
        <Button type="submit" className="w-full">Send request</Button>
      </form>
    </Dialog>
  );
}

export function ReportDialog({ type, id, what, onClose }: { type: ReportTarget; id: string; what: string; onClose: () => void }) {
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
        <p className="text-muted">Reports are private. The person you report isn’t told who sent it.</p>
        <fieldset><legend className="sr-only">Reason</legend>
          {Object.entries(REPORT_REASONS).map(([k, label]) => <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3"><input type="radio" name="report" checked={reason === k} onChange={() => setReason(k as ReportReason)} className="size-5 accent-green" />{label}</label>)}
        </fieldset>
        <Field label="Anything that helps us check (optional)">{(fid) => <textarea id={fid} className="field" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <Button type="submit" className="w-full" disabled={!reason}>Send report</Button>
      </form>
    </Dialog>
  );
}
