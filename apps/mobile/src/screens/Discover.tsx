import { useDeferredValue, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { keepPreviousData } from '@tanstack/react-query';
import { Search as Glass } from 'lucide-react-native';
import { DISCIPLINES } from '@kala/types';
import type { Search } from '@kala/api-client/contract';
import { api, useScreenQuery, useSession } from '../lib/app';
import type { Tabs } from '../lib/nav';
import { C } from '../theme';
import { CollectionList, People, VideoTile, Wall } from '../components/cards';
import { Button, Chip, Empty, Input, Load, Page, Select, Tabs as UiTabs } from '../components/ui';

const TABS = [['works', 'Works'], ['videos', 'Videos'], ['artists', 'People'], ['collections', 'Collections']] as const;

export function Discover({ route }: BottomTabScreenProps<Tabs, 'Discover'>) {
  const { data: me } = useSession(), asked = route.params;
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(asked?.tab ?? 'works'), [q, setQ] = useState(asked?.q ?? ''), [discipline, setDiscipline] = useState(''), [city, setCity] = useState('');
  // A tag or a "See all" elsewhere in the app brings its own search.
  useEffect(() => { if (asked?.tab) { setTab(asked.tab); setQ(asked.q ?? ''); if (asked.q) { setDiscipline(''); setCity(''); } } }, [asked]);
  const s: Search = { q: useDeferredValue(q), discipline, city: tab === 'artists' ? city : '' };
  const { data: cities } = useScreenQuery({ queryKey: ['cities'], queryFn: () => api.cities(), enabled: tab === 'artists' });
  const artists = useScreenQuery({ queryKey: ['d-artists', me?.id, s], queryFn: () => api.discoverArtists(s), enabled: tab === 'artists', placeholderData: keepPreviousData });
  const works = useScreenQuery({ queryKey: ['d-works', me?.id, s], queryFn: () => api.discoverWorks(s), enabled: tab === 'works', placeholderData: keepPreviousData });
  const videos = useScreenQuery({ queryKey: ['videos', me?.id], queryFn: () => api.videos(), enabled: tab === 'videos' });
  const collections = useScreenQuery({ queryKey: ['d-collections', me?.id, s], queryFn: () => api.discoverCollections(s), enabled: tab === 'collections', placeholderData: keepPreviousData });
  const filtered = !!(s.q || discipline || s.city), key = JSON.stringify(s), word = (s.q ?? '').trim().toLowerCase().replace(/^#/, '');
  const none = <Empty title={filtered ? 'Nothing matches that yet' : 'Nothing here yet'} action={filtered ? <Button look="quiet" label="Clear the search" onPress={() => { setQ(''); setDiscipline(''); setCity(''); }} /> : undefined}>{filtered ? undefined : 'New people and works will appear here as they join.'}</Empty>;
  return (
    <Page>
      <View><Input accessibilityLabel="Search" style={{ paddingLeft: 46, minHeight: 52, fontSize: 17 }} autoCapitalize="none" autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" placeholder="Search a name, a title or #tag" value={q} onChangeText={setQ} /><View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 15 }}><Glass size={21} color={C.muted} /></View></View>
      <View style={{ height: 6 }} /><UiTabs tabs={TABS} now={tab} onChange={setTab} />
      {tab === 'artists' && (cities?.length ?? 0) > 1 && <View style={{ marginBottom: 14 }}><Select label="City" value={city} options={[['', 'Every city'], ...(cities ?? []).map((c) => [c, c] as const)]} onChange={setCity} /></View>}
      {tab !== 'collections' && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 20 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>{['', ...DISCIPLINES].map((d) => <Chip key={d} label={d || 'All'} on={discipline === d} onPress={() => setDiscipline(d)} />)}</ScrollView>}
      {tab === 'artists' && <Load q={artists}>{(d) => d.length ? <People key={key} people={d} /> : none}</Load>}
      {tab === 'works' && <Load q={works}>{(d) => d.length ? <Wall key={key} works={d} /> : none}</Load>}
      {tab === 'videos' && <Load q={videos}>{(all) => { const d = all.filter((v) => (!discipline || v.discipline === discipline) && `${v.title} ${v.owner.displayName} ${v.tags.join(' ')}`.toLowerCase().includes(word)); return d.length ? <View style={{ gap: 24 }}>{d.map((v) => <VideoTile key={v.id} v={v} />)}</View> : none; }}</Load>}
      {tab === 'collections' && <Load q={collections}>{(d) => d.length ? <CollectionList cs={d} /> : none}</Load>}
    </Page>
  );
}
