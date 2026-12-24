import { useDeferredValue, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { keepPreviousData } from '@tanstack/react-query';
import { Search as Glass } from 'lucide-react-native';
import { DISCIPLINES } from '@kala/types';
import type { Search } from '@kala/api-client/contract';
import { api, useScreenQuery, useSession } from '../lib/app';
import type { Tabs } from '../lib/nav';
import { C } from '../theme';
import { CollectionList, People, Wall } from '../components/cards';
import { T } from '../components/text';
import { Button, Empty, Input, Load, Page, Select, Title } from '../components/ui';

const TABS = [['artists', 'People'], ['works', 'Artworks'], ['collections', 'Collections']] as const;

export function Discover({ route }: BottomTabScreenProps<Tabs, 'Discover'>) {
  const { data: me } = useSession(), asked = route.params;
  const [tab, setTab] = useState(asked?.tab ?? 'artists'), [q, setQ] = useState(asked?.q ?? ''), [discipline, setDiscipline] = useState(''), [city, setCity] = useState('');
  // A tag or a "See all" elsewhere in the app brings its own search.
  useEffect(() => { if (asked?.tab) { setTab(asked.tab); setQ(asked.q ?? ''); if (asked.q) { setDiscipline(''); setCity(''); } } }, [asked]);
  const s: Search = { q: useDeferredValue(q), discipline, city };
  const { data: cities } = useScreenQuery({ queryKey: ['cities'], queryFn: () => api.cities() });
  const artists = useScreenQuery({ queryKey: ['d-artists', me?.id, s], queryFn: () => api.discoverArtists(s), enabled: tab === 'artists', placeholderData: keepPreviousData });
  const works = useScreenQuery({ queryKey: ['d-works', me?.id, s], queryFn: () => api.discoverWorks(s), enabled: tab === 'works', placeholderData: keepPreviousData });
  const collections = useScreenQuery({ queryKey: ['d-collections', me?.id, s], queryFn: () => api.discoverCollections(s), enabled: tab === 'collections', placeholderData: keepPreviousData });
  const filtered = !!(q || discipline || city), key = JSON.stringify(s);
  const none = <Empty title={filtered ? 'Nothing matches that yet' : 'You’ve met everyone here'} action={filtered ? <Button look="quiet" label="Clear search and filters" onPress={() => { setQ(''); setDiscipline(''); setCity(''); }} /> : undefined}>{filtered ? undefined : 'New people and works will appear here as they join.'}</Empty>;
  return (
    <Page>
      <Title sub="Suggestions come from what you love and collect, never from follower counts.">Discover</Title>
      <View><Input accessibilityLabel="Search" style={{ paddingLeft: 44 }} autoCapitalize="none" autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" placeholder="Search a name, a title or #tag" value={q} onChangeText={setQ} /><View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 14 }}><Glass size={19} color={C.muted} /></View></View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <View style={{ flex: 1.2 }}><Select label="Art form" value={discipline} options={[['', 'Every art form'], ...DISCIPLINES.map((d) => [d, d] as const)]} onChange={setDiscipline} /></View>
        <View style={{ flex: 1 }}><Select label="City" value={city} options={[['', 'Anywhere'], ...(cities ?? []).map((c) => [c, c] as const)]} onChange={setCity} /></View>
      </View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: C.line, marginTop: 14, marginBottom: 22 }}>
        {TABS.map(([k, label]) => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, marginBottom: -1, borderBottomWidth: 3, borderColor: tab === k ? C.green : 'transparent' }}><T w={500} color={tab === k ? C.greenDeep : C.muted}>{label}</T></Pressable>)}
      </View>
      {tab === 'artists' && <Load q={artists}>{(d) => d.length ? <People key={key} people={d} /> : none}</Load>}
      {tab === 'works' && <Load q={works}>{(d) => d.length ? <Wall key={key} works={d} /> : none}</Load>}
      {tab === 'collections' && <Load q={collections}>{(d) => d.length ? <CollectionList cs={d} /> : none}</Load>}
    </Page>
  );
}
