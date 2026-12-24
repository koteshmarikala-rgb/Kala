import { Link, Navigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { REPORT_REASONS, type Severity } from '@kala/types';
import { ago, api, useAct, useSession } from '../lib/api';
import { Button, Empty, Load, Page, Title } from '../components/ui';

const LOOK: Record<Severity, string> = { critical: 'bg-danger text-white', high: 'bg-terracotta', medium: 'bg-marigold', low: 'bg-line' };

export function Moderation() {
  const { data: me } = useSession(), { act } = useAct();
  const q = useQuery({ queryKey: ['reports', me?.id], queryFn: () => api.reports(), enabled: !!me?.isAdmin });
  if (me && !me.isAdmin) return <Navigate to="/" replace />;
  return (
    <Page narrow>
      <Title sub="The most serious reports come first. Anything past its target time is marked overdue.">Moderation</Title>
      <p className="-mt-3 mb-7"><Link to="/admin/numbers" className="inline-flex min-h-11 items-center font-medium text-green underline">See the launch numbers</Link></p>
      <Load q={q}>{(rs) => rs.length ? <ul className="space-y-4">{rs.map((r) => (
        <li key={r.id} className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex gap-4">
            {r.work?.thumbUrl && <img src={r.work.thumbUrl} alt="" className="size-24 shrink-0 rounded-[4px] object-cover" />}
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-3 py-0.5 text-[15px] font-medium capitalize ${LOOK[r.severity]}`}>{r.severity}</span>{r.overdue && <strong className="text-danger">Overdue</strong>}<span className="text-muted">{ago(r.createdAt)}</span></p>
              <h2 className="mt-2 text-xl font-semibold">{REPORT_REASONS[r.reason]}</h2>
              <p className="break-words"><span className="capitalize">{r.targetType}</span> by <Link to={`/u/${r.owner.username}`} className="text-green underline">{r.owner.displayName}</Link>: {r.targetType === 'theatre' ? <Link to={`/theatres/${r.targetId}`} className="text-green underline">{r.excerpt}</Link> : r.work ? <Link to={`/w/${r.work.id}`} className="text-green underline">{r.excerpt}</Link> : r.excerpt}</p>
            </div>
          </div>
          <p className="mt-3 text-muted">{r.reporter.displayName} reported this{r.note && `: “${r.note}”`}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {r.targetType !== 'profile' && <Button look="danger" onClick={() => act(() => api.resolveReport(r.id, 'hide'), 'Hidden. Both people are told.')}>{r.targetType === 'work' ? 'Hide work' : r.targetType === 'theatre' ? 'Hide theatre' : r.targetType === 'message' ? 'Remove message' : 'Remove comment'}</Button>}
            <Button look="quiet" onClick={() => act(() => api.resolveReport(r.id, 'dismiss'), 'Closed. The reporter is told.')}>Keep it up</Button>
          </div>
        </li>))}</ul> : <Empty title="All clear">There are no open reports.</Empty>}</Load>
    </Page>
  );
}
