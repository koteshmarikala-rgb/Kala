import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, useSession } from '../lib/api';
import { CollectionTile, People, Wall } from '../components/cards';
import { ButtonLink, Load, Page } from '../components/ui';

/** A section with nothing in it isn't shown. */
export const Section = ({ title, show, more, children }: { title: string; show: number; more?: string; children: ReactNode }) => show ? (
  <section className="mb-14">
    <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-[28px] leading-tight font-semibold">{title}</h2>{more && <Link to={more} className="shrink-0 py-2 font-medium text-green underline underline-offset-4">See all</Link>}</div>
    {children}
  </section>
) : null;

export function Home() {
  const { data: me } = useSession();
  const q = useQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() });
  return (
    <Page>
      <h1 className="sr-only">Home</h1>
      <Load q={q}>{(h) => <>
        <Section title="Made for you" show={h.forYou.length} more="/discover?tab=works"><Wall works={h.forYou} /></Section>
        <Section title="People you might get along with" show={h.artists.length} more="/discover"><People people={h.artists.slice(0, 3)} /></Section>
        <Section title="From people you follow" show={h.following.length}><Wall works={h.following} /></Section>
        {!h.following.length && <div className="mb-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green-soft p-6"><p className="text-lg">Follow a few creators and their new work will appear here.</p><ButtonLink to="/discover">Find people</ButtonLink></div>}
        <Section title="Collections you may love" show={h.collections.length} more="/discover?tab=collections"><div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{h.collections.map((c, i) => <CollectionTile key={c.id} c={c} position={i} />)}</div></Section>
        <Section title="First works from new artists" show={h.newArtists.length}><Wall works={h.newArtists} /></Section>
        <Section title="Most collected this week" show={h.trending.length}><Wall works={h.trending} /></Section>
      </>}</Load>
    </Page>
  );
}
