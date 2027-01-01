import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { REPORT_REASONS, type Decision } from '@kala/types';
import { ago, api, useAct, useSession } from '../lib/api';
import { Button, Confirm, Dialog, Empty, Field, Load, Page, Title } from '../components/ui';

const date = (at: string) => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const WHAT = { work: 'Your work', comment: 'Your comment', message: 'A message you sent', theatre: 'Your theatre', profile: 'Your account' } as const;
const titled = (d: Decision) => (d.action === 'restrict' ? 'You were stopped from posting' : d.targetType === 'profile' ? (d.action === 'suspend' ? 'Your account was suspended' : 'Your account was suspended for good') : `${WHAT[d.targetType]}${d.subject ? ` “${d.subject}”` : ''} was ${d.targetType === 'work' || d.targetType === 'theatre' ? 'hidden' : 'removed'}`);

function Card({ d }: { d: Decision }) {
  const { act } = useAct(), [open, setOpen] = useState(false), [words, setWords] = useState('');
  return (
    <li className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-xl font-semibold break-words">{titled(d)}</h2>
      <p className="mt-1 text-muted">{REPORT_REASONS[d.reason]}, {ago(d.createdAt)}</p>
      {d.appeal ? <div className="mt-4 space-y-3 border-l-4 border-marigold pl-4">
        <p className="break-words whitespace-pre-line"><strong className="font-semibold">You wrote:</strong> {d.appeal.statement}</p>
        {d.appeal.decidedAt ? <p className="break-words whitespace-pre-line"><strong className="font-semibold">{d.appeal.restored ? 'KALA changed its decision:' : 'KALA kept its decision:'}</strong> {d.appeal.answer}</p> : <p className="text-muted">A moderator is looking again. The answer will be here and in your notifications.</p>}
      </div> : open ? <form className="mt-4 space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await act(async () => { await api.appeal(d.id, words); return true; }, 'Sent. A moderator will look again.')) setOpen(false); }}>
        <Field label="Why do you see it differently?" hint="You can reply once, so include everything that matters.">{(id) => <textarea id={id} autoFocus className="field" rows={5} maxLength={2000} value={words} onChange={(e) => setWords(e.target.value)} />}</Field>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!words.trim()}>Send</Button><Button look="bare" onClick={() => setOpen(false)}>Cancel</Button></div>
      </form> : <Button look="quiet" className="mt-4" onClick={() => setOpen(true)}>Ask for another look</Button>}
    </li>
  );
}

export function DecisionsPage() {
  const { data: me } = useSession(), q = useQuery({ queryKey: ['standing', me?.id], queryFn: () => api.standing() });
  return (
    <Page narrow>
      <Title sub="What KALA hid or removed of yours in the past 180 days, and why.">Decisions</Title>
      <Load q={q}>{(s) => <>{s.suspension?.scope === 'posting' && <div className="mb-6 rounded-2xl bg-marigold p-5"><p className="font-semibold">You can’t post until {date(s.suspension.until!)}</p><p className="mt-1 break-words whitespace-pre-line">{s.suspension.note}</p></div>}{s.decisions.length ? <ul className="space-y-4">{s.decisions.map((d) => <Card key={d.id} d={d} />)}</ul> : <Empty title="Nothing here">KALA hasn’t hidden anything of yours.</Empty>}</>}</Load>
    </Page>
  );
}

/** All that a suspended person can do here: read why, reply, take their data, or leave. */
export function Suspended() {
  const { act, say } = useAct(), navigate = useNavigate(), { data: me } = useSession(), [copy, setCopy] = useState(''), [deleting, setDeleting] = useState(false);
  const q = useQuery({ queryKey: ['standing', me?.id], queryFn: () => api.standing() });
  return (
    <Page narrow>
      <Load q={q}>{(s) => <>
        <Title sub={s.suspension && (s.suspension.until ? `Until ${date(s.suspension.until)}. Until then, nobody else can see your profile or your work.` : 'For good. Nobody else can see your profile or your work.')}>Your account is suspended</Title>
        {s.suspension && <div className="mb-8 rounded-2xl bg-marigold p-5"><p className="font-semibold">{REPORT_REASONS[s.suspension.reason]}</p><p className="mt-1 break-words whitespace-pre-line">{s.suspension.note}</p></div>}
        <ul className="space-y-4">{s.decisions.map((d) => <Card key={d.id} d={d} />)}</ul>
      </>}</Load>
      <h2 className="mt-12 mb-4 text-2xl font-semibold">Your data and account</h2>
      <div className="flex flex-wrap gap-2">
        <Button look="quiet" onClick={async () => { const t = await act(() => api.exportData()); if (t) setCopy(t); }}>Get a copy of my data</Button>
        <Button look="quiet" onClick={async () => { await act(() => api.signOut(), 'You’re signed out.'); navigate('/'); }}>Sign out</Button>
        <Button look="bare" className="!text-danger" onClick={() => setDeleting(true)}>Delete my account</Button>
      </div>
      {copy && <Dialog wide title="Your data" onClose={() => setCopy('')}><textarea readOnly aria-label="Your data" className="field font-mono !text-sm" rows={14} value={copy} /><Button className="mt-4" onClick={() => navigator.clipboard.writeText(copy).then(() => say('Copied.'), () => say('Select the text and copy it.'))}>Copy all</Button></Dialog>}
      {deleting && <Confirm title="Delete your account?" action="Delete everything" onClose={() => setDeleting(false)} onYes={async () => { await act(() => api.deleteAccount(), 'Your account and everything in it is gone.'); navigate('/', { replace: true }); }}>Your works, collections, comments and connections will be removed. This can’t be undone.</Confirm>}
    </Page>
  );
}
