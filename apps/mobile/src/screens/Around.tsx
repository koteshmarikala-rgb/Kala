import { useState, type ReactNode } from 'react';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { List, Map as MapIcon, Search } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ago, plural, timing, useScreenQuery, useSession } from '../lib/app';
import { SampleMap, samplePlaces, type Place } from '../lib/backend';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { Crest } from '../components/cards';
import { Heading, T } from '../components/text';
import { Button, Empty, IconButton, Load, Page, Picture, Section } from '../components/ui';

/** What's happening nearby. Shows places and theatres, never where a person is. */
export function Around() {
  const nav = useNav(), inset = useSafeAreaInsets(), [map, setMap] = useState(!!SampleMap);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: inset.top + (Platform.OS === 'web' ? 10 : 6), paddingBottom: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Heading size={30} style={{ flex: 1 }} maxFontSizeMultiplier={1.15}>Around you</Heading>
        <IconButton label="Search works, people and collections" icon={Search} onPress={() => nav.navigate('Discover')} />
        {SampleMap && <Button look="quiet" icon={map ? List : MapIcon} label={map ? 'List' : 'Map'} onPress={() => setMap(!map)} />}
      </View>
      {map && SampleMap ? <PlaceMap Drawing={SampleMap} /> : <Nearby />}
    </View>
  );
}

const usePictures = () => { const { data: me } = useSession(); return useScreenQuery({ queryKey: ['d-works', me?.id, {}], queryFn: () => api.discoverWorks({}) }); };
const go = (nav: ReturnType<typeof useNav>, p: Place) => (p.challenge ? nav.push('Challenge', { id: p.challenge }) : p.theatre ? nav.push('Theatre', { id: p.theatre }) : nav.push('Work', { id: p.works[0]! }));
function PlaceMap({ Drawing }: { Drawing: NonNullable<typeof SampleMap> }) {
  const { width } = useWindowDimensions(), [tall, setTall] = useState(0), [at, setAt] = useState(samplePlaces[0]!), nav = useNav(), inset = useSafeAreaInsets(), { data: works } = usePictures();
  const still = (p: Place) => works?.find((w) => p.works.includes(w.id) && w.thumbUrl)?.thumbUrl;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setTall(e.nativeEvent.layout.height)}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: -90, height: tall + 90 }}><Drawing /></View>
      {tall > 0 && samplePlaces.map((p) => { const on = p.id === at.id, y = p.y * (tall + 90) - 90, uri = still(p); return (
        <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}, ${plural(p.works.length, 'work')}`} accessibilityState={{ selected: on }} onPress={() => setAt(p)} style={{ position: 'absolute', left: p.x * width - 65, top: y - p.size / 2, width: 130, alignItems: 'center' }}>
          <View style={[{ width: p.size, height: p.size, borderRadius: 18, borderWidth: 3, borderColor: on ? C.main : '#fff', overflow: 'hidden', backgroundColor: C.soft }, on && { boxShadow: '0 0 34px 10px rgba(246,176,34,0.55)' }]}>{uri && <Picture uri={uri} style={{ width: '100%', height: '100%' }} />}</View>
          <View style={{ position: 'absolute', left: 65 + p.size / 2 - 15, top: -11, minWidth: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.main : '#fff' }}><T size={14} w={700} color={C.night} maxFontSizeMultiplier={1}>{p.works.length}</T></View>
          <T size={14} w={600} center maxFontSizeMultiplier={1.1} style={{ marginTop: 4, textShadowColor: C.canvas, textShadowRadius: 6 }}>{p.name}</T>
        </Pressable>); })}
      <Pressable accessibilityRole="button" onPress={() => go(nav, at)} style={{ position: 'absolute', left: 14, right: 14, bottom: Math.max(16, inset.bottom + 6) + 82, borderRadius: 24, padding: 13, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 78, height: 78, borderRadius: 14, overflow: 'hidden', backgroundColor: C.edge }}>{still(at) && <Picture uri={still(at)!} style={{ width: '100%', height: '100%' }} />}</View>
        <View style={{ flex: 1 }}><T size={15} w={600} color="#a3400f">{at.when}</T><T head size={21} color={C.night} numberOfLines={2}>{at.title}</T><T size={15} color="#4d4763">{at.name}, {plural(at.works.length, 'work')}</T></View>
      </Pressable>
    </View>
  );
}

const Item = ({ picture, title, text, when, onPress }: { picture: ReactNode; title: string; text: string; when?: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, borderBottomWidth: 1, borderColor: C.line, opacity: pressed ? 0.6 : 1 })}>{picture}<View style={{ flex: 1 }}><T head size={20} numberOfLines={2}>{title}</T><T size={15} color={C.muted} numberOfLines={2}>{text}</T>{!!when && <T size={15} color={C.main}>{when}</T>}</View></Pressable>
);
const SQUARE = { width: 72, height: 72, borderRadius: 14 } as const;
function Nearby() {
  const { data: me } = useSession(), nav = useNav(), inset = useSafeAreaInsets(), { data: works } = usePictures();
  const home = useScreenQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() }), { data: now } = useScreenQuery({ queryKey: ['happenings', me?.id], queryFn: () => api.happenings() });
  return (
    <Page><View style={{ marginTop: -14, paddingBottom: inset.bottom + 70 }}><Load q={home}>{(h) => {
      const others = (now?.busyTheatres ?? []).filter((t) => !h.theatres.some((x) => x.id === t.id)), news = (id: string) => now?.updates.find((u) => u.theatre?.id === id);
      return <>
        <Section title="On campus" show={samplePlaces.length}><View>{samplePlaces.map((p) => { const w = works?.find((x) => p.works.includes(x.id) && x.thumbUrl); return <Item key={p.id} title={p.name} text={`${p.title}, ${plural(p.works.length, 'work')}`} when={p.when} onPress={() => go(nav, p)} picture={w ? <Picture uri={w.thumbUrl!} style={SQUARE} /> : <View style={[SQUARE, { backgroundColor: C.soft }]} />} />; })}</View></Section>
        <Section title="Challenges" show={h.challenges.length} more={() => nav.navigate('Challenges')}><View>{h.challenges.slice(0, 3).map((c) => <Item key={c.id} title={c.title} text={c.theatre?.name ?? 'Open to everyone'} when={timing(c).replace(/^./, (x) => x.toUpperCase())} onPress={() => nav.push('Challenge', { id: c.id })} picture={c.covers[0] ? <Picture uri={c.covers[0]} style={SQUARE} /> : <Crest t={{ id: c.id, name: c.title, covers: [] }} size={72} />} />)}</View></Section>
        <Section title="Your theatres and clubs" show={h.theatres.length}><View>{h.theatres.map((t) => { const u = news(t.id); return <Item key={t.id} title={t.name} text={u?.body ?? plural(t.memberCount, 'member')} when={u && ago(u.createdAt)} onPress={() => nav.push('Theatre', { id: t.id })} picture={<Crest t={t} size={72} />} />; })}</View></Section>
        <Section title={now?.city ? `More in ${now.city}` : 'More theatres'} show={others.length}><View>{others.map((t) => <Item key={t.id} title={t.name} text={t.about || plural(t.memberCount, 'member')} onPress={() => nav.push('Theatre', { id: t.id })} picture={<Crest t={t} size={72} />} />)}</View></Section>
        {!samplePlaces.length && !h.challenges.length && !h.theatres.length && !others.length && <Empty title="Quiet for now">Theatres, clubs and challenges near you will show up here.</Empty>}
        <Button wide big look="quiet" label="See all theatres" onPress={() => nav.navigate('AllTheatres')} />
      </>;
    }}</Load></View></Page>
  );
}
