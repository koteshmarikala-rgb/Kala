import { useState } from 'react';
import { COMPLAINT_KINDS, type ComplaintKind, type ComplaintStatus } from '@kala/types';
import { ago, api, useAct } from '../lib/api';
import { Button, Field } from './ui';

const PROMISE: Record<ComplaintKind, string> = {
  intimate: 'KALA aims to decide within 2 hours.', order: 'KALA aims to act within 3 hours.', copyright: 'KALA aims to settle this within 7 days. The other person can give their side.', privacy: 'KALA aims to settle this within 7 days.', other: 'KALA aims to settle this within 7 days.',
};

/** For anyone, with or without an account. */
export function Complaint() {
  const { act } = useAct(), [sent, setSent] = useState<number | null>(null), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ kind: '' as ComplaintKind | '', name: '', email: '', link: '', details: '' }), set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  if (sent) return (
    <div role="status" className="rounded-2xl bg-green-soft p-6">
      <h2 className="text-2xl font-semibold">We have your complaint</h2>
      <p className="mt-2 text-lg">Its number is <strong className="tabular-nums">{sent}</strong>. Keep it: with your email address, it opens the answer on this page.</p>
      <p className="mt-2 text-green-deep">{PROMISE[f.kind as ComplaintKind]}</p>
      <Button look="quiet" className="mt-4" onClick={() => { setSent(null); set({ kind: '', link: '', details: '' }); }}>Send another</Button>
    </div>
  );
  return (
    <form className="space-y-5" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const n = await act(() => api.fileComplaint({ ...f, kind: f.kind as ComplaintKind })); setBusy(false); if (n) setSent(n); }}>
      <Field label="What is it about?" hint={f.kind && PROMISE[f.kind]}>{(id) => <select id={id} required className="field" value={f.kind} onChange={(e) => set({ kind: e.target.value as ComplaintKind })}><option value="" disabled>Choose one</option>{(Object.keys(COMPLAINT_KINDS) as ComplaintKind[]).map((k) => <option key={k} value={k}>{COMPLAINT_KINDS[k]}</option>)}</select>}</Field>
      <Field label="What happened?" hint="Don’t attach or describe more than we need to find it.">{(id) => <textarea id={id} required className="field" rows={5} maxLength={4000} value={f.details} onChange={(e) => set({ details: e.target.value })} />}</Field>
      <Field label="Link to it on KALA (optional)">{(id) => <input id={id} className="field" inputMode="url" maxLength={500} placeholder="https://" value={f.link} onChange={(e) => set({ link: e.target.value })} />}</Field>
      <Field label="Your name">{(id) => <input id={id} required className="field" autoComplete="name" maxLength={100} value={f.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="Your email" hint="Only KALA moderators see it.">{(id) => <input id={id} type="email" required className="field" autoComplete="email" maxLength={200} value={f.email} onChange={(e) => set({ email: e.target.value })} />}</Field>
      <Button type="submit" disabled={busy}>Send complaint</Button>
    </form>
  );
}

export function FollowComplaint() {
  const { act } = useAct(), [number, setNumber] = useState(''), [email, setEmail] = useState(''), [found, setFound] = useState<ComplaintStatus | null>(null);
  return (
    <form className="space-y-5" onSubmit={async (e) => { e.preventDefault(); setFound(await act(() => api.complaintStatus(Number(number), email)) ?? null); }}>
      <Field label="Complaint number">{(id) => <input id={id} required className="field" inputMode="numeric" pattern="[0-9]{4,10}" value={number} onChange={(e) => setNumber(e.target.value.trim())} />}</Field>
      <Field label="The email you gave">{(id) => <input id={id} type="email" required className="field" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Button type="submit" look="quiet">See the answer</Button>
      {found && <div role="status" className="rounded-2xl bg-green-soft p-5"><p className="font-semibold">{found.answeredAt ? 'KALA’s answer' : 'A moderator is looking at it'}</p>{found.answer && <p className="mt-1 break-words whitespace-pre-line">{found.answer}</p>}<p className="mt-1 text-green-deep">You wrote {ago(found.createdAt)}.</p></div>}
    </form>
  );
}
