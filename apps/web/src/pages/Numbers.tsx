import type { ReactNode } from 'react';
import { Link, Navigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { GroupNumbers, Part } from '@kala/types';
import { ago, api, useSession } from '../lib/api';
import { Load, Page, Title } from '../components/ui';

/** Goals from the Hyderabad launch plan, as percentages. */
const ROWS: { key: Exclude<keyof GroupNumbers, 'joined'>; label: string; hint: string; creators?: number; viewers?: number }[] = [
  { key: 'back7', label: 'Came back within 7 days', hint: 'The number to watch.', creators: 30, viewers: 30 },
  { key: 'back30', label: 'Came back after 30 days', hint: 'Visited on day 30 or later.', creators: 20, viewers: 20 },
  { key: 'acted', label: 'Took a first step within 7 days', hint: 'Creators published. Viewers tapped a feeling, followed, commented, collected or published.', creators: 40, viewers: 40 },
  { key: 'entered', label: 'Took part in a challenge this week', hint: 'Out of those who visited in the past 7 days.', creators: 25, viewers: 10 },
  { key: 'posted', label: 'Has published something', hint: 'Viewers can take the stage too.', viewers: 10 },
];
const percent = (p: Part) => Math.round((100 * p.n) / p.of);
const short = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function Share({ part, goal }: { part: Part; goal?: number }) {
  if (!part.of) return <span className="text-muted">Too early to say</span>;
  return (
    <>
      <span className="text-2xl font-semibold tabular-nums">{percent(part)}%</span>
      {goal !== undefined && percent(part) >= goal && <span className="ml-2 inline-block rounded-full bg-green-soft px-2.5 text-[15px] font-medium text-green-deep">Goal met</span>}
      <span className="block text-[15px] text-muted">{part.n} of {part.of}{goal !== undefined && `, goal ${goal}%`}</span>
    </>
  );
}
const Fact = ({ label, children }: { label: string; children: ReactNode }) => <div className="rounded-2xl border border-line bg-surface p-5"><dt className="font-medium">{label}</dt><dd className="mt-2">{children}</dd></div>;

export function Numbers() {
  const { data: me } = useSession();
  const q = useQuery({ queryKey: ['launch-numbers', me?.id], queryFn: () => api.launchNumbers(), enabled: !!me?.isAdmin });
  if (me && !me.isAdmin) return <Navigate to="/" replace />;
  return (
    <Page narrow>
      <Title sub="Is KALA worth coming back to? These are totals only, without KALA’s own moderators.">Launch numbers</Title>
      <Load q={q}>{(n) => <>
        <table className="w-full table-fixed text-left align-top">
          <caption className="sr-only">Creators and viewers compared</caption>
          <thead><tr className="border-b border-line"><td className="max-sm:hidden sm:w-[44%]" /><th scope="col" className="py-3 pr-3 font-semibold">Creators</th><th scope="col" className="py-3 font-semibold">Viewers</th></tr></thead>
          {/* On a phone each question sits on its own line, above its two answers. */}
          <tbody>
            <Row label="Joined" hint="Viewers are here to look and listen only. Anyone who also makes things counts as a creator.">{(['creators', 'viewers'] as const).map((g) => <td key={g} className="py-3 pr-3 align-top"><span className="text-2xl font-semibold tabular-nums">{n[g].joined}</span><span className="block text-[15px] text-muted">goal {g === 'creators' ? 100 : 400} by day 90</span></td>)}</Row>
            {ROWS.map((r) => <Row key={r.key} label={r.label} hint={r.hint}>{(['creators', 'viewers'] as const).map((g) => <td key={g} className="py-3 pr-3 align-top"><Share part={n[g][r.key]} goal={r[g]} /></td>)}</Row>)}
          </tbody>
        </table>
        <dl className="mt-10 grid gap-4 sm:grid-cols-3">
          <Fact label="Joined from a shared link"><Share part={n.shared} goal={30} /></Fact>
          <Fact label="Challenge entries someone answered"><Share part={n.answered} goal={20} /></Fact>
          <Fact label="Works on KALA"><span className="text-2xl font-semibold tabular-nums">{n.works}</span><span className="block text-[15px] text-muted">goal 100 by day 30</span></Fact>
        </dl>
        <h2 className="mt-12 mb-3 text-[28px] leading-tight font-semibold">Week by week</h2>
        <table className="w-full text-left tabular-nums max-sm:text-[15px]">
          <thead><tr className="border-b border-line">{['Week from', 'Joined', 'Visited', 'Entries', 'Answers'].map((h) => <th key={h} scope="col" className="py-3 pr-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{n.weeks.map((w, i) => <tr key={w.start} className="border-b border-line"><th scope="row" className="py-3 pr-2 font-normal">{short(w.start)}{!i && <span className="text-muted"> so far</span>}</th>{[w.joined, w.active, w.entries, w.interpretations].map((x, k) => <td key={k} className="py-3 pr-2">{x}</td>)}</tr>)}</tbody>
        </table>
        <p className="mt-4 text-[15px] text-muted">Weeks run Friday to Thursday, in India’s time. Entries are works made for a challenge, and answers are Interpretations. With small groups, a few people can move a percentage a lot.</p>
        <Use />
        <p className="mt-8"><Link to="/admin" className="text-green underline">Back to moderation</Link></p>
      </>}</Load>
    </Page>
  );
}

const words = (event: string) => event.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
function Use() {
  const q = useQuery({ queryKey: ['use-numbers'], queryFn: () => api.useNumbers() });
  return <Load q={q}>{(u) => <>
    <h2 className="mt-12 mb-2 text-[28px] leading-tight font-semibold">What people do</h2>
    <p className="mb-3 text-muted">How often each thing happened in the past 7 days, and in the 7 before. KALA doesn’t record who.</p>
    {u.events.length ? <table className="w-full text-left tabular-nums"><thead><tr className="border-b border-line">{['', 'This week', 'Before'].map((h) => <th key={h} scope="col" className="py-3 pr-2 font-semibold">{h || <span className="sr-only">What</span>}</th>)}</tr></thead><tbody>{u.events.map((e) => <tr key={e.event} className="border-b border-line"><th scope="row" className="py-3 pr-2 font-normal">{words(e.event)}</th><td className="py-3 pr-2">{e.week}</td><td className="py-3 pr-2 text-muted">{e.before}</td></tr>)}</tbody></table> : <p>Nothing counted yet.</p>}
    <h2 className="mt-12 mb-2 text-[28px] leading-tight font-semibold">Errors this week</h2>
    {u.errors.length ? <ul className="space-y-3">{u.errors.map((e) => <li key={e.message + e.place + e.version + e.platform} className="rounded-xl border border-line bg-surface p-4"><p className="break-words font-medium">{e.message}</p><p className="text-[15px] break-words text-muted">{e.n} {e.n === 1 ? 'time' : 'times'}, last {ago(e.lastAt)}, on {e.place}, {e.platform} {e.version}</p></li>)}</ul> : <p>None reported.</p>}
  </>}</Load>;
}

const Row = ({ label, hint, children }: { label: string; hint: string; children: ReactNode }) => (
  <>
    <tr className="sm:hidden"><th scope="rowgroup" colSpan={2} className="pt-4 font-medium">{label}<span className="block text-[15px] font-normal text-muted">{hint}</span></th></tr>
    <tr className="border-b border-line"><th scope="row" className="py-3 pr-6 align-top font-medium max-sm:hidden">{label}<span className="block text-[15px] font-normal text-muted">{hint}</span></th>{children}</tr>
  </>
);
