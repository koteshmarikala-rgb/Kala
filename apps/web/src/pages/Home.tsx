import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, useSession } from '../lib/api';
import { ChallengePanel, CollectionTile, PairTile, People, Wall } from '../components/cards';
import { TheatreTile } from './Theatres';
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
        <Section title={h.challenges.length === 1 ? 'Challenge running now' : 'Challenges running now'} show={h.challenges.length} more="/challenges"><div className="space-y-6">{h.challenges.map((c) => <ChallengePanel key={c.id} c={c} />)}</div></Section>
        <Section title={h.theatres.length === 1 ? `On stage at ${h.theatres[0]!.name}` : 'On stage at your theatres'} show={h.fromTheatres.length} more={h.theatres.length === 1 ? `/theatres/${h.theatres[0]!.id}` : '/theatres'}><Wall works={h.fromTheatres} /></Section>
        {h.theatres.length ? <Section title="Your theatres" show={h.theatres.length > 1 || !h.fromTheatres.length ? 1 : 0}><div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{h.theatres.map((t) => <TheatreTile key={t.id} t={t} />)}</div></Section>
          : <div className="mb-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-ink p-6 text-white"><p className="max-w-xl text-lg">Find the theatre of your university, workplace or city, or open one for your friends.</p><ButtonLink to="/theatres" className="!bg-marigold !text-ink hover:!bg-[#f2d58d]">See theatres</ButtonLink></div>}
        <Section title="Made for you" show={h.forYou.length} more="/discover?tab=works"><Wall works={h.forYou} /></Section>
        <Section title="One work, answered with another" show={h.interpretations.length}><div className="grid gap-x-6 gap-y-9 md:grid-cols-2">{h.interpretations.map((p) => <PairTile key={p.answer.id} pair={p} />)}</div></Section>
        <Section title="People you might get along with" show={h.artists.length} more="/discover"><People people={h.artists.slice(0, 3)} /></Section>
        <Section title="From people you follow" show={h.following.length}><Wall works={h.following} /></Section>
        {!h.following.length && <div className="mb-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green-soft p-6"><p className="text-lg">Follow a few people and their new work will appear here.</p><ButtonLink to="/discover">Find people</ButtonLink></div>}
        <Section title="Collections you may love" show={h.collections.length} more="/discover?tab=collections"><div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{h.collections.map((c, i) => <CollectionTile key={c.id} c={c} position={i} />)}</div></Section>
        <Section title="First works from new members" show={h.newArtists.length}><Wall works={h.newArtists} /></Section>
        <Section title="Most collected this week" show={h.trending.length}><Wall works={h.trending} /></Section>
      </>}</Load>
    </Page>
  );
}
