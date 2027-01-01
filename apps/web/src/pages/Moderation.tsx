import { useState, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { COMPLAINT_KINDS, DECISIONS, REPORT_REASONS, type AppealView, type ComplaintKind, type ComplaintView, type MemberState, type Profile, type ReportReason, type ReportView, type Severity } from '@kala/types';
import { COMPLAINT_HOURS } from '@kala/business-logic';
import { ago, api, plural, useAct, useSession } from '../lib/api';
import { Avatar, Button, Check, Dialog, Empty, Field, Load, Page, Title } from '../components/ui';

const LOOK: Record<Severity, string> = { critical: 'bg-danger text-white', high: 'bg-terracotta', medium: 'bg-marigold', low: 'bg-line' };
const TABS = ['Reports', 'Appeals', 'Complaints', 'People', 'Record'] as const;
type Tab = (typeof TABS)[number];
const Card = ({ children }: { children: ReactNode }) => <li className="rounded-2xl border border-line bg-surface p-5">{children}</li>;
const Name = ({ p }: { p: Profile }) => <Link to={`/u/${p.username}`} className="text-green underline">{p.displayName}</Link>;
const date = (at: string) => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const reasonOf = (r: string) => REPORT_REASONS[r as ReportReason] ?? COMPLAINT_KINDS[r as ComplaintKind] ?? r;

export function Moderation() {
  const { act } = useAct();
  const { data: me } = useSession(), [tab, setTab] = useState<Tab>('Reports');
  const reports = useQuery({ queryKey: ['reports', me?.id], queryFn: () => api.reports(), enabled: !!me?.isAdmin });
  const desk = useQuery({ queryKey: ['desk', me?.id], queryFn: () => api.desk(), enabled: !!me?.isAdmin });
  if (me && !me.isAdmin) return <Navigate to="/" replace />;
  const waiting: Partial<Record<Tab, number>> = { Reports: reports.data?.length, Appeals: desk.data?.appeals.length, Complaints: desk.data?.complaints.length, People: desk.data?.toApprove.filter((s) => !s.mine).length };
  return (
    <Page narrow>
      <Title>Moderation</Title>
      <p className="-mt-3 mb-5"><Link to="/admin/numbers" className="inline-flex min-h-11 items-center font-medium text-green underline">See the launch numbers</Link></p>
      <div role="tablist" aria-label="Moderation" className="mb-7 flex flex-wrap gap-2">{TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-11 rounded-full border px-4 font-medium ${tab === t ? 'border-ink bg-ink text-canvas' : 'border-[#cfc9bd] bg-surface hover:border-ink'}`}>{t}{waiting[t] ? <span className={`ml-2 rounded-full px-2 text-[15px] ${tab === t ? 'bg-marigold text-ink' : 'bg-danger text-white'}`}>{waiting[t]}</span> : null}</button>)}</div>
      <div role="tabpanel" aria-label={tab}>
        {tab === 'Reports' && desk.data && <div className="mb-5"><Check checked={desk.data.hideAtOnce} onChange={(on) => act(() => api.setHideAtOnce(on), on ? 'Urgent reports hide the work at once.' : 'Work stays up until you decide.')}>Hide work at once when it’s reported for nudity or child safety, until one of us decides.</Check></div>}
        {tab === 'Reports' && <Load q={reports}>{(rs) => (rs.length ? <ul className="space-y-4">{rs.map((r) => <Report key={r.id} r={r} />)}</ul> : <Empty title="All clear">There are no open reports.</Empty>)}</Load>}
        {tab === 'Appeals' && <Load q={desk}>{(d) => (d.appeals.length ? <ul className="space-y-4">{d.appeals.map((a) => <Appeal key={a.id} a={a} />)}</ul> : <Empty title="No appeals waiting">When someone asks for another look at a decision, it comes here.</Empty>)}</Load>}
        {tab === 'Complaints' && <Load q={desk}>{(d) => (d.complaints.length ? <ul className="space-y-4">{[...d.complaints].sort((a, b) => due(a) - due(b)).map((c) => <ComplaintCard key={c.id} c={c} />)}</ul> : <Empty title="No complaints waiting">These come from the page “Raise a concern”, which works without an account.</Empty>)}</Load>}
        {tab === 'People' && <People />}
        {tab === 'Record' && <Log />}
      </div>
    </Page>
  );
}

function Report({ r }: { r: ReportView }) {
  const { act } = useAct(), [suspending, setSuspending] = useState(false);
  return (
    <Card>
      <div className="flex gap-4">
        {r.work?.thumbUrl && <img src={r.work.thumbUrl} alt="" className={`size-24 shrink-0 rounded-[4px] object-cover ${r.held ? 'blur-md hover:blur-none' : ''}`} />}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-3 py-0.5 text-[15px] font-medium capitalize ${LOOK[r.severity]}`}>{r.severity}</span>{r.overdue && <strong className="text-danger">Overdue</strong>}<span className="text-muted">{ago(r.createdAt)}</span></p>
          <h2 className="mt-2 text-xl font-semibold">{REPORT_REASONS[r.reason]}</h2>
          <p className="break-words"><span className="capitalize">{r.targetType}</span> by <Name p={r.owner} />: {r.targetType === 'theatre' ? <Link to={`/theatres/${r.targetId}`} className="text-green underline">{r.excerpt}</Link> : r.work ? <Link to={`/w/${r.work.id}`} className="text-green underline">{r.excerpt}</Link> : r.excerpt}</p>
        </div>
      </div>
      <p className="mt-3 break-words text-muted">{r.reporter.displayName} reported this{r.note && `: “${r.note}”`}{!!r.wrongReports && <strong className="block font-medium text-ink">{plural(r.wrongReports, 'urgent report')} by them turned out to be wrong this year.</strong>}</p>
      {r.takenBy && <p className="mt-2 font-medium">{r.mine ? 'You’re on this.' : `${r.takenBy} is on this.`}</p>}
      {r.held && <p className="mt-2 rounded-xl bg-marigold px-4 py-2">This work is already hidden, until you decide.</p>}
      {!!r.strikes && <p className="mt-2 font-medium">{plural(r.strikes, 'decision')} against {r.owner.displayName} in the past year{r.copyrightStrikes ? `, ${r.copyrightStrikes} about copyright` : ''}.{(r.copyrightStrikes ?? 0) >= 2 && ' Consider a suspension.'}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {!r.takenBy && <Button look="quiet" onClick={() => act(() => api.takeReport(r.id), 'It’s yours. The others can see that you’re on it.')}>I’m on it</Button>}
        {r.targetType !== 'profile' && <Button look="danger" onClick={() => act(() => api.resolveReport(r.id, 'hide'), 'Done. Both people are told.')}>{{ work: r.held ? 'Keep it hidden' : 'Hide work', theatre: 'Hide theatre', message: 'Remove message', comment: 'Remove comment' }[r.targetType]}</Button>}
        <Button look="quiet" onClick={() => act(() => api.resolveReport(r.id, 'dismiss'), 'Closed. The reporter is told.')}>{r.held ? 'Put it back' : 'Keep it up'}</Button>
        {!r.ownerSuspended && !r.owner.isAdmin && <Button look="bare" onClick={() => setSuspending(true)}>Limit {r.owner.displayName.split(' ')[0]}…</Button>}
      </div>
      {suspending && <SuspendDialog person={r.owner} reason={r.reason} onClose={() => setSuspending(false)} />}
    </Card>
  );
}

const LENGTHS: [string, string][] = [['1', '1 day'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['', 'For good']];
function SuspendDialog({ person, reason: first, onClose }: { person: Profile; reason?: ReportReason; onClose: () => void }) {
  const { act } = useAct(), [reason, setReason] = useState<ReportReason | ''>(first ?? ''), [note, setNote] = useState(''), [days, setDays] = useState('7'), [scope, setScope] = useState<'posting' | 'everything'>('posting');
  return (
    <Dialog title={`Limit ${person.displayName}?`} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act(async () => { await api.suspend(person.id, { reason: reason as ReportReason, note, scope, days: days ? Number(days) : null }); return true; }, scope === 'posting' ? `${person.displayName} can’t post for now.` : `${person.displayName} is suspended.`)) onClose(); }}>
        <fieldset><legend className="mb-1 font-medium">What changes. Choose the lightest that works.</legend>
          {([['posting', 'Stop them posting', 'They can look and tap feelings, but not share, comment or message.'], ['everything', 'Suspend the account', 'Nobody sees their profile or work, and they can’t use KALA.']] as const).map(([v, l, t]) => <label key={v} className="flex cursor-pointer items-start gap-3 py-2"><input type="radio" name="scope" checked={scope === v} onChange={() => { setScope(v); if (v === 'posting' && !days) setDays('30'); }} className="mt-1 size-5 shrink-0 accent-green" /><span><span className="block font-medium">{l}</span><span className="text-muted">{t}</span></span></label>)}
        </fieldset>
        <p className="text-muted">Either way, they can read why and reply once.</p>
        <Field label="Why">{(id) => <select id={id} required className="field" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}><option value="" disabled>Choose one</option>{(Object.keys(REPORT_REASONS) as ReportReason[]).map((k) => <option key={k} value={k}>{REPORT_REASONS[k]}</option>)}</select>}</Field>
        <Field label="What they’ll read">{(id) => <textarea id={id} required className="field" rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <Field label="For how long" hint={!days && 'It starts with 30 days. A second moderator has to agree before it’s for good.'}>{(id) => <select id={id} className="field" value={days} onChange={(e) => setDays(e.target.value)}>{LENGTHS.filter(([v]) => v || scope === 'everything').map(([v, l]) => <option key={l} value={v}>{l}</option>)}</select>}</Field>
        <div className="flex justify-end gap-2"><Button look="bare" onClick={onClose}>Cancel</Button><Button type="submit" look="danger">{scope === 'posting' ? 'Stop posting' : 'Suspend'}</Button></div>
      </form>
    </Dialog>
  );
}

/** One line of reasons, then a choice. The person reads what's written here. */
function Answer({ label, children }: { label: string; children: (words: string) => ReactNode }) {
  const [words, setWords] = useState('');
  return <div className="mt-4 space-y-3"><Field label={label}>{(id) => <textarea id={id} className="field" rows={3} maxLength={2000} value={words} onChange={(e) => setWords(e.target.value)} />}</Field><div className="flex flex-wrap gap-2">{children(words)}</div></div>;
}

function Appeal({ a }: { a: AppealView }) {
  const { act } = useAct(), to = a.targetType === 'work' ? `/w/${a.targetId}` : a.targetType === 'theatre' ? `/theatres/${a.targetId}` : null;
  return (
    <Card>
      <p className="text-muted">{ago(a.createdAt)}</p>
      <h2 className="mt-1 text-xl font-semibold"><Name p={a.person} /> asks for another look</h2>
      <p className="mt-2 break-words">{a.targetType === 'profile' ? DECISIONS[a.action] : <><span className="capitalize">{a.targetType}</span>: {to ? <Link to={to} className="text-green underline">{a.subject}</Link> : `“${a.subject}”`}</>}</p>
      <p className="text-muted">{REPORT_REASONS[a.reason]}. Decided by {a.decidedBy ?? 'a moderator who has left'}, {ago(a.decidedAt)}.{a.note && ` ${a.note}`}</p>
      <p className="mt-3 border-l-4 border-marigold pl-4 break-words whitespace-pre-line">{a.statement}</p>
      {a.mayDecide ? <Answer label="Your answer, which they’ll read">{(words) => <>
        <Button disabled={!words.trim()} onClick={() => act(() => api.decideAppeal(a.id, true, words), 'Undone. They’re told.')}>{a.targetType === 'profile' ? 'Undo it' : 'Put it back'}</Button>
        <Button look="quiet" disabled={!words.trim()} onClick={() => act(() => api.decideAppeal(a.id, false, words), 'Kept. They’re told.')}>Keep the decision</Button>
      </>}</Answer> : <p className="mt-4 rounded-xl bg-green-soft px-4 py-3">You took part in this decision, so a different moderator has to look again. If KALA has no other moderator yet, it waits until there is one.</p>}
    </Card>
  );
}

const due = (c: ComplaintView) => Date.parse(c.createdAt) + COMPLAINT_HOURS[c.kind] * 3_600_000;
function ComplaintCard({ c }: { c: ComplaintView }) {
  const { act } = useAct(), left = due(c) - Date.now(), hours = Math.round(Math.abs(left) / 3_600_000);
  return (
    <Card>
      <p className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-3 py-0.5 text-[15px] font-medium ${COMPLAINT_HOURS[c.kind] < 24 ? LOOK.critical : LOOK.medium}`}>{c.number}</span>{left < 0 ? <strong className="text-danger">Overdue</strong> : <span>{hours < 1 ? 'Under an hour left' : hours < 48 ? `${plural(hours, 'hour')} left` : `${Math.round(hours / 24)} days left`}</span>}<span className="text-muted">{ago(c.createdAt)}</span></p>
      <h2 className="mt-2 text-xl font-semibold">{COMPLAINT_KINDS[c.kind]}</h2>
      <p className="mt-2 break-words whitespace-pre-line">{c.details}</p>
      {/* Typed by a stranger, so it's shown as words and never as a link. */}
      {c.link && <p className="mt-2 break-all text-muted">{c.link}</p>}
      <p className="mt-2 break-words text-muted">From {c.name}, {c.email}</p>
      <Answer label="Your answer, which they’ll read with their number">{(words) => <Button disabled={!words.trim()} onClick={() => act(() => api.answerComplaint(c.id, words), 'Answered and closed.')}>Answer and close</Button>}</Answer>
    </Card>
  );
}

function People() {
  const { act } = useAct(), { data: me } = useSession(), [q, setQ] = useState(''), term = q.trim();
  const desk = useQuery({ queryKey: ['desk', me?.id], queryFn: () => api.desk() });
  const found = useQuery({ queryKey: ['members', term], queryFn: () => api.findMembers(term), enabled: term.length >= 2 });
  return (
    <>
      {!!desk.data?.toApprove.length && <ul className="mb-8 space-y-4">{desk.data.toApprove.map((s) => <Card key={s.id}>
        <h2 className="text-xl font-semibold">Suspend {s.person.displayName} for good?</h2>
        <p className="mt-1 text-muted">{REPORT_REASONS[s.reason]}. Already suspended until {date(s.until)}.</p><p className="mt-2 break-words">{s.note}</p>
        {s.mine ? <p className="mt-3 rounded-xl bg-green-soft px-4 py-3">You asked for this, so another moderator has to agree.</p> : <Button look="danger" className="mt-4" onClick={() => act(() => api.approveSuspension(s.id), 'Suspended for good.')}>Agree</Button>}
      </Card>)}</ul>}
      <Field label="Find someone" hint="By name, username, or their full email address.">{(id) => <input id={id} type="search" className="field" value={q} onChange={(e) => setQ(e.target.value)} />}</Field>
      <div className="mt-6">{term.length >= 2 && <Load q={found}>{(ms) => (ms.length ? <ul className="space-y-4">{ms.map((m) => <Member key={m.person.id} m={m} />)}</ul> : <Empty title="Nobody by that name" />)}</Load>}</div>
    </>
  );
}

function Member({ m: { person: p, ...m } }: { m: MemberState }) {
  const { act } = useAct(), [suspending, setSuspending] = useState(false);
  return (
    <Card>
      <div className="flex items-center gap-3"><Avatar person={p} size={48} /><div className="min-w-0"><p className="text-xl font-semibold break-words"><Name p={p} /></p><p className="break-words text-muted">@{p.username}{p.isAdmin && ', KALA moderator'}</p></div></div>
      <p className="mt-3">Joined {date(m.joinedAt)}. {m.lastSignIn ? `Last signed in ${ago(m.lastSignIn)}.` : ''} {m.emailConfirmed ? 'Their email works.' : 'They haven’t confirmed their email.'} {m.strikes ? `${plural(m.strikes, 'decision')} against them this year.` : ''}{m.wrongReports ? ` ${plural(m.wrongReports, 'urgent report')} by them turned out to be wrong this year.` : ''}</p>
      {m.suspension ? <>
        <p className="mt-3 rounded-xl bg-marigold px-4 py-3">{m.suspension.scope === 'posting' ? 'Can’t post' : 'Suspended'} {m.suspension.until ? `until ${date(m.suspension.until)}` : 'for good'}: {m.suspension.note}</p>
        <Answer label="Why end it early? This goes in the record.">{(words) => <Button look="quiet" disabled={!words.trim()} onClick={() => act(() => api.liftSuspension(p.id, words), 'They can use all of KALA again.')}>End it now</Button>}</Answer>
      </> : !p.isAdmin && <Button look="quiet" className="mt-4" onClick={() => setSuspending(true)}>Limit or suspend…</Button>}
      {suspending && <SuspendDialog person={p} onClose={() => setSuspending(false)} />}
    </Card>
  );
}

function Log() {
  const q = useQuery({ queryKey: ['decision-log'], queryFn: () => api.decisionLog() });
  return <Load q={q}>{(rows) => (rows.length ? <>
    <p className="mb-4 text-muted">Every decision, newest first. Nobody can change or remove one.</p>
    <ol className="divide-y divide-line border-y border-line">{rows.map((r) => <li key={r.id} className="py-4">
      <p className="font-medium break-words">{DECISIONS[r.action]}: {r.subject || r.targetType}{r.owner && r.owner !== r.subject && `, by ${r.owner}`}</p>
      <p className="text-[15px] break-words text-muted">{reasonOf(r.reason)}. {r.moderator ?? 'Automatic'}, {ago(r.createdAt)}.{r.note && ` “${r.note}”`} Rules of {r.rules}.</p>
    </li>)}</ol>
  </> : <Empty title="No decisions yet" />)}</Load>;
}
