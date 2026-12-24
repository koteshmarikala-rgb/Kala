import { View } from 'react-native';
import { api, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { Banner, ChallengePanel, CollectionList, PairTile, People, TheatreTile, Wall } from '../components/cards';
import { Load, Page, Section } from '../components/ui';
import { LegalLinks } from './Landing';

export function Home() {
  const { data: me } = useSession(), nav = useNav();
  const q = useScreenQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() });
  const discover = (tab: 'artists' | 'works' | 'collections') => nav.navigate('Start', { screen: 'Discover', params: { tab } });
  const theatres = () => nav.navigate('Start', { screen: 'Theatres' });
  return (
    <Page>
      <Load q={q}>{(h) => { const only = h.theatres.length === 1 ? h.theatres[0]! : null; return <>
        <Section title={h.challenges.length === 1 ? 'Challenge running now' : 'Challenges running now'} show={h.challenges.length} more={() => nav.navigate('Challenges')}><View style={{ gap: 18 }}>{h.challenges.map((c) => <ChallengePanel key={c.id} c={c} />)}</View></Section>
        <Section title={only ? `On stage at ${only.name}` : 'On stage at your theatres'} show={h.fromTheatres.length} more={only ? () => nav.push('Theatre', { id: only.id }) : theatres}><Wall works={h.fromTheatres} /></Section>
        {h.theatres.length ? <Section title="Your theatres" show={h.theatres.length > 1 || !h.fromTheatres.length ? 1 : 0}><View style={{ gap: 18 }}>{h.theatres.map((t) => <TheatreTile key={t.id} t={t} />)}</View></Section>
          : <Banner dark text="Find the theatre of your university, workplace or city, or open one for your friends." action="See theatres" onPress={theatres} />}
        <Section title="Made for you" show={h.forYou.length} more={() => discover('works')}><Wall works={h.forYou} /></Section>
        <Section title="One work, answered with another" show={h.interpretations.length}><View style={{ gap: 28 }}>{h.interpretations.map((p) => <PairTile key={p.answer.id} pair={p} />)}</View></Section>
        <Section title="People you might get along with" show={h.artists.length} more={() => discover('artists')}><People people={h.artists.slice(0, 3)} /></Section>
        <Section title="From people you follow" show={h.following.length}><Wall works={h.following} /></Section>
        {!h.following.length && <Banner text="Follow a few people and their new work will appear here." action="Find people" onPress={() => discover('artists')} />}
        <Section title="Collections you may love" show={h.collections.length} more={() => discover('collections')}><CollectionList cs={h.collections} /></Section>
        <Section title="First works from new members" show={h.newArtists.length}><Wall works={h.newArtists} /></Section>
        <Section title="Most collected this week" show={h.trending.length}><Wall works={h.trending} /></Section>
        <LegalLinks />
      </>; }}</Load>
    </Page>
  );
}
