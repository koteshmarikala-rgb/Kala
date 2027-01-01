import { useDeferredValue, useEffect, useRef, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { keepPreviousData, useInfiniteQuery, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { Search as Glass } from 'lucide-react';
import { DISCIPLINES } from '@kala/types';
import { PAGE_SIZE, type Search } from '@kala/api-client';
import { api, useSession } from '../lib/api';
import { CollectionTile, People, Wall } from '../components/cards';
import { Button, Empty, Load, Page, Title } from '../components/ui';

const TABS = [['artists', 'People'], ['works', 'Artworks'], ['collections', 'Collections']] as const;

/** One page at a time. Something that moved between pages isn't shown twice. */
function usePages<T extends { id: string }>(key: string, who: string | undefined, s: Search, fetch: (s: Search) => Promise<T[]>, enabled: boolean) {
  const q = useInfiniteQuery({ queryKey: [key, 'pages', who, s], initialPageParam: 0, queryFn: ({ pageParam }) => fetch({ ...s, page: pageParam }), getNextPageParam: (last: T[], all) => (last.length < PAGE_SIZE ? undefined : all.length), placeholderData: keepPreviousData, enabled });
  const data = q.data && [...new Map(q.data.pages.flat().map((x) => [x.id, x])).values()];
  return { q: { ...q, data } as unknown as UseQueryResult<T[]>, more: q.hasNextPage, loading: q.isFetchingNextPage, next: () => { q.fetchNextPage(); } };
}

export function Discover() {
  const [params, setParams] = useSearchParams(), { data: me } = useSession();
  const tab = params.get('tab') ?? 'artists';
  // The address updates a moment after each change, so quick changes build on the latest one, not on what's on screen.
  const latest = useRef(params);
  useEffect(() => { latest.current = params; }, [params]);
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(latest.current);
    if (v) p.set(k, v); else p.delete(k);
    latest.current = p;
    setParams(p, { replace: true });
  };
  const q = params.get('q') ?? '', discipline = params.get('discipline') ?? '', city = params.get('city') ?? '';
  const s: Search = { q: useDeferredValue(q), discipline, city };
  const { data: cities } = useQuery({ queryKey: ['cities'], queryFn: () => api.cities() });
  const artists = usePages('d-artists', me?.id, s, (x) => api.discoverArtists(x), tab === 'artists');
  const works = usePages('d-works', me?.id, s, (x) => api.discoverWorks(x), tab === 'works');
  const collections = usePages('d-collections', me?.id, s, (x) => api.discoverCollections(x), tab === 'collections');
  const shown = tab === 'works' ? works : tab === 'collections' ? collections : artists;
  const filtered = !!(q || discipline || city);
  const some = (n: number, body: ReactNode) => n ? body : <Empty title={filtered ? 'Nothing matches that yet' : 'You’ve met everyone here'}>{filtered ? <Button look="quiet" className="mt-3" onClick={() => setParams({ tab })}>Clear search and filters</Button> : 'New people and works will appear here as they join.'}</Empty>;
  return (
    <Page>
      <Title sub="Suggestions come from what you love and collect, never from follower counts.">Discover</Title>
      <div className="mb-5 grid gap-3 md:grid-cols-[1fr_auto_auto]">
        <label className="relative block"><span className="sr-only">Search</span><Glass size={20} className="absolute top-3.5 left-4 text-muted" /><input type="search" className="field !pl-12" placeholder="Search a name, a title or #tag" value={q} onChange={(e) => set('q', e.target.value)} /></label>
        <select aria-label="Art form" className="field" value={discipline} onChange={(e) => set('discipline', e.target.value)}><option value="">Every art form</option>{DISCIPLINES.map((d) => <option key={d}>{d}</option>)}</select>
        <select aria-label="City" className="field" value={city} onChange={(e) => set('city', e.target.value)}><option value="">Anywhere</option>{cities?.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <div role="tablist" aria-label="What to discover" className="mb-7 flex gap-1 border-b border-line">
        {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => set('tab', k)} className={`-mb-px min-h-12 border-b-[3px] px-3 font-medium sm:px-4 ${tab === k ? 'border-green text-green-deep' : 'border-transparent text-muted hover:text-ink'}`}>{label}</button>)}
      </div>
      {tab === 'artists' && <Load q={artists.q}>{(d) => some(d.length, <People key={JSON.stringify(s)} people={d} />)}</Load>}
      {tab === 'works' && <Load q={works.q}>{(d) => some(d.length, <Wall key={JSON.stringify(s)} works={d} wide />)}</Load>}
      {tab === 'collections' && <Load q={collections.q}>{(d) => some(d.length, <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{d.map((c, i) => <CollectionTile key={c.id} c={c} position={i} />)}</div>)}</Load>}
      {shown.more && <div className="mt-10 text-center"><Button look="quiet" disabled={shown.loading} onClick={shown.next}>{shown.loading ? 'Loading…' : 'Show more'}</Button></div>}
    </Page>
  );
}
