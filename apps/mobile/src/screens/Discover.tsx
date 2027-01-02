import { useDeferredValue, useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { ScrollView, View } from 'react-native';
import { keepPreviousData, useInfiniteQuery, type UseQueryResult } from '@tanstack/react-query';
import { Search as Glass } from 'lucide-react-native';
import { DISCIPLINES } from '@kala/types';
import { PAGE_SIZE, type Search } from '@kala/api-client/contract';
import { api, useScreenQuery, useSession } from '../lib/app';
import type { Props } from '../lib/nav';
import { C } from '../theme';
import { CollectionList, People, VideoTile, Apart } from '../components/cards';
import { Heading } from '../components/text';
import { Button, Chip, Empty, Input, Load, Page, Select, Tabs as UiTabs, Title } from '../components/ui';

const TABS = [['works', 'Works'], ['videos', 'Videos'], ['artists', 'People'], ['collections', 'Collections']] as const;

/** One page at a time. Something that moved between pages isn't shown twice. */
function usePages<X extends { id: string }>(key: string, who: string | undefined, s: Search, fetch: (s: Search) => Promise<X[]>, enabled: boolean) {
  const q = useInfiniteQuery({ queryKey: [key, 'pages', who, s], initialPageParam: 0, queryFn: ({ pageParam }) => fetch({ ...s, page: pageParam }), getNextPageParam: (last: X[], all) => (last.length < PAGE_SIZE ? undefined : all.length), placeholderData: keepPreviousData, enabled, subscribed: useIsFocused() });
  const data = q.data && [...new Map(q.data.pages.flat().map((x) => [x.id, x])).values()];
  return { q: { ...q, data } as unknown as UseQueryResult<X[]>, more: q.hasNextPage, loading: q.isFetchingNextPage, next: () => { q.fetchNextPage(); } };
}

export function Discover({ route }: Props<'Discover'>) {
  const { data: me } = useSession(), asked = route.params;
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(asked?.tab ?? 'works'), [q, setQ] = useState(asked?.q ?? ''), [discipline, setDiscipline] = useState(''), [city, setCity] = useState('');
  // A tag or a "See all" elsewhere in the app brings its own search.
  useEffect(() => { if (asked?.tab) { setTab(asked.tab); setQ(asked.q ?? ''); if (asked.q) { setDiscipline(''); setCity(''); } } }, [asked]);
  const s: Search = { q: useDeferredValue(q), discipline, city: tab === 'artists' ? city : '' };
  const { data: cities } = useScreenQuery({ queryKey: ['cities'], queryFn: () => api.cities(), enabled: tab === 'artists' });
  const artists = usePages('d-artists', me?.id, s, (x) => api.discoverArtists(x), tab === 'artists');
  const works = usePages('d-works', me?.id, s, (x) => api.discoverWorks(x), tab === 'works');
  const videos = useScreenQuery({ queryKey: ['videos', me?.id], queryFn: () => api.videos(), enabled: tab === 'videos' });
  const collections = usePages('d-collections', me?.id, s, (x) => api.discoverCollections(x), tab === 'collections'), shown = { works, artists, collections, videos: null }[tab];
  const filtered = !!(s.q || discipline || s.city), key = JSON.stringify(s), word = (s.q ?? '').trim().toLowerCase().replace(/^#/, '');
  const none = <Empty title={filtered ? 'Nothing matches that yet' : 'Nothing here yet'} action={filtered ? <Button look="quiet" label="Clear the search" onPress={() => { setQ(''); setDiscipline(''); setCity(''); }} /> : undefined} />;
  return (
    <Page>
      <Title>Search</Title>
      <View><Input accessibilityLabel="Search" style={{ paddingLeft: 46, minHeight: 52, fontSize: 15 }} autoCapitalize="none" autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" placeholder="Search a name, a title or #tag" value={q} onChangeText={setQ} /><View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 15 }}><Glass size={21} color={C.muted} /></View></View>
      <View style={{ height: 14 }} /><UiTabs tabs={TABS} now={tab} onChange={setTab} />
      {tab === 'artists' && (cities?.length ?? 0) > 1 && <View style={{ marginBottom: 14 }}><Select label="City" value={city} options={[['', 'Every city'], ...(cities ?? []).map((c) => [c, c] as const)]} onChange={setCity} /></View>}
      {tab !== 'collections' && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 20 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>{['', ...DISCIPLINES].map((d) => <Chip key={d} label={d || 'All'} on={discipline === d} onPress={() => setDiscipline(d)} />)}</ScrollView>}
      {tab === 'artists' && <Load q={artists.q}>{(d) => d.length ? <People key={key} people={d} /> : none}</Load>}
      {tab === 'works' && <Load q={works.q}>{(d) => d.length ? <Apart key={key} works={d} all /> : none}</Load>}
      {tab === 'videos' && <Load q={videos}>{(all) => { const d = all.filter((v) => (!discipline || v.discipline === discipline) && `${v.title} ${v.owner.displayName} ${v.tags.join(' ')}`.toLowerCase().includes(word)); const mine = d.filter((v) => v.ownerId === me?.id), others = d.filter((v) => v.ownerId !== me?.id);
        return d.length ? <View style={{ gap: 24 }}>{mine.length > 0 && <Heading size={21}>My uploads</Heading>}{mine.map((v) => <VideoTile key={v.id} v={v} />)}{mine.length > 0 && others.length > 0 && <Heading size={21}>From everyone else</Heading>}{others.map((v) => <VideoTile key={v.id} v={v} />)}</View> : none; }}</Load>}
      {tab === 'collections' && <Load q={collections.q}>{(d) => d.length ? <CollectionList cs={d} /> : none}</Load>}
      {shown?.more && <Button look="quiet" wide busy={shown.loading} label="Show more" onPress={shown.next} style={{ marginTop: 24 }} />}
    </Page>
  );
}
