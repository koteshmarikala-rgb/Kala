import { useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { ChevronDown, List, Map as MapIcon, MapPinPlus, Search } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PlaceCard } from '@kala/types';
import { api, ago, plural, timing, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C, HUES } from '../theme';
import { Shape } from '../components/blocks';
import { Arts, useArt } from '../components/arts';
import { Crest } from '../components/cards';
import { Ground, onMap, Pin, PlaceForm, settle, usePlaces } from '../components/places';
import { Heading, T } from '../components/text';
import { Button, Empty, IconButton, Load, Menu, Page, Picture, Section, Tip } from '../components/ui';

/** What's happening nearby. Shows places and theatres, never where a person is. */
export function Around() {
  const nav = useNav(), inset = useSafeAreaInsets(), { width } = useWindowDimensions(), { data: me } = useSession(), { data: all } = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  // Clubs share their theatre's places, so only theatres have a map.
  const mine = all?.filter((t) => t.role && !t.partOf) ?? [], [chosen, setChosen] = useState(''), at = mine.find((t) => t.id === chosen) ?? mine[0], art = useArt(), q = usePlaces(at?.id, art);
  const [asList, setAsList] = useState(false), [lit, setLit] = useState(''), [open, setOpen] = useState<'add' | 'theatres' | null>(null), map = !!at && !q.isError && !asList;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ overflow: 'hidden', backgroundColor: HUES.teal.back, paddingTop: inset.top + (Platform.OS === 'web' ? 10 : 6), paddingBottom: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Shape cut="quarter" size={130} color={HUES.teal.b} style={{ right: -20, top: -30 }} /><Shape cut="ring" size={64} color={HUES.teal.a} middle={HUES.teal.back} style={{ left: 176, top: -24 }} />
        <View style={{ flex: 1 }}><Heading size={27} style={{ lineHeight: 31 }} maxFontSizeMultiplier={1.15}>Around you</Heading>
          {map && (mine.length > 1 ? <Pressable accessibilityRole="button" accessibilityLabel={`${at.name}. Choose another theatre`} hitSlop={10} onPress={() => setOpen('theatres')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><T size={13} color={HUES.teal.soft} numberOfLines={1} style={{ flexShrink: 1 }}>{at.name}</T><ChevronDown size={16} color={C.muted} /></Pressable> : <T size={13} color={HUES.teal.soft} numberOfLines={1}>{at.name}</T>)}</View>
        <IconButton label="Search works, people and collections" icon={Search} onPress={() => nav.navigate('Discover')} />
        {map && q.data && <IconButton label="Add a place" icon={MapPinPlus} onPress={() => setOpen('add')} />}
        {at && !q.isError && (width < 350 ? <IconButton icon={map ? List : MapIcon} label={map ? 'List' : 'Map'} onPress={() => setAsList(map)} /> : <Button look="quiet" icon={map ? List : MapIcon} label={map ? 'List' : 'Map'} onPress={() => setAsList(map)} />)}
      </View>
      {all && (map ? <PlaceMap key={at.id} places={q.data} on={lit} setOn={setLit} onAdd={() => setOpen('add')} /> : <Nearby places={q.data} />)}
      {open === 'add' && at && <PlaceForm theatreId={at.id} onDone={setLit} onClose={() => setOpen(null)} />}
      {open === 'theatres' && <Menu title="Whose map?" onClose={() => setOpen(null)} items={mine.map((t) => ({ label: t.name, icon: MapIcon, onPress: () => setChosen(t.id) }))} />}
    </View>
  );
}

const newest = (p: PlaceCard) => p.latest[0], words = (p: PlaceCard) => (p.count ? plural(p.count, 'work') : 'Nothing from here yet');
/** Places on a drawn ground. Tapping one lights it up, and the card opens it. */
function PlaceMap({ places, on, setOn, onAdd }: { places?: PlaceCard[]; /** The one that's lit. */ on: string; setOn: (id: string) => void; onAdd: () => void }) {
  const art = useArt(), { width } = useWindowDimensions(), [room, setRoom] = useState(0), nav = useNav(), inset = useSafeAreaInsets();
  const foot = Math.max(16, inset.bottom + 6) + 82, below = foot + 158, ps = settle(places ?? []), tall = Math.max(room, 84 + below + Math.ceil(ps.length / 2) * 116), dots = ps.map((p) => onMap(p, width, tall, below));
  // The liveliest place is lit first.
  const at = ps.find((p) => p.id === on) ?? [...ps].sort((a, b) => (newest(b)?.createdAt ?? '').localeCompare(newest(a)?.createdAt ?? ''))[0], w = at && newest(at), still = at?.latest.find((x) => x.thumbUrl)?.thumbUrl;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
      {room > 0 && <ScrollView scrollEnabled={tall > room} showsVerticalScrollIndicator={false}><View style={{ height: tall }}><Ground dots={dots} wide={width} tall={tall} />{ps.map((p, i) => <Pin key={p.id} p={p} at={dots[i]!} on={p.id === at?.id} onPress={() => setOn(p.id)} />)}</View></ScrollView>}
      {/* Spaces that are waiting, until there's a first place. */}
      {places && !ps.length && room > 0 && ([[0.24, 0.26, 76], [0.72, 0.17, 62], [0.68, 0.42, 88]] as const).map(([x, y, size]) => <Pressable key={x} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={onAdd} style={{ position: 'absolute', left: x * width - size / 2, top: y * (room - foot) + 30, width: size, height: size, borderRadius: 22, borderWidth: 2, borderStyle: 'dashed', borderColor: C.main, backgroundColor: 'rgba(246,176,34,0.14)', alignItems: 'center', justifyContent: 'center' }}><MapPinPlus size={size * 0.36} color={C.main} /></Pressable>)}
      <Arts style={{ position: 'absolute', left: 16, top: 6 }} />
      {places && (at ? <Pressable accessibilityRole="button" onPress={() => nav.push('Place', { id: at.id })} style={{ position: 'absolute', left: 14, right: 14, bottom: foot, borderRadius: 24, padding: 13, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 78, height: 78, borderRadius: 14, overflow: 'hidden', backgroundColor: C.edge }}>{still && <Picture uri={still} style={{ width: '100%', height: '100%' }} />}</View>
        <View style={{ flex: 1 }}><T size={13} w={600} color="#a3400f">{w ? `New ${ago(w.createdAt)}` : art ? `No ${art.toLowerCase()} from here yet` : 'Nothing from here yet'}</T><T head size={18} color={C.night} numberOfLines={2}>{at.name}</T>{(!!w || !!art) && <T size={13} color="#4d4763" numberOfLines={1}>{w ? words(at) : 'See everything made here'}</T>}</View>
      </Pressable> : <View style={{ position: 'absolute', left: 14, right: 14, bottom: foot, borderRadius: 24, padding: 18, gap: 10, backgroundColor: '#fff' }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T head size={18} color={C.night} style={{ lineHeight: 23, flex: 1 }}>Where do people make things here?</T><Tip title="Places on the map" color="#4d4763">Name a place, such as the open-air theatre or the canteen. Works made there show up on the map.</Tip></View><Button big wide icon={MapPinPlus} label="Add the first place" onPress={onAdd} /></View>)}
    </View>
  );
}

const Item = ({ picture, title, text, when, onPress }: { picture: ReactNode; title: string; text: string; when?: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, backgroundColor: C.surface, padding: 12, marginBottom: 10, opacity: pressed ? 0.6 : 1 })}>{picture}<View style={{ flex: 1 }}><T head size={18} numberOfLines={2}>{title}</T><T size={13} color={C.muted} numberOfLines={2}>{text}</T>{!!when && <T size={13} color={C.main}>{when}</T>}</View></Pressable>
);
const SQUARE = { width: 82, height: 82, borderRadius: 16 } as const;
function Nearby({ places = [] }: { places?: PlaceCard[] }) {
  const { data: me } = useSession(), nav = useNav(), inset = useSafeAreaInsets(), art = useArt();
  const home = useScreenQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() }), { data: now } = useScreenQuery({ queryKey: ['happenings', me?.id], queryFn: () => api.happenings() });
  return (
    <Page><View style={{ paddingBottom: inset.bottom + 70 }}><Load q={home}>{(h) => {
      const others = (now?.busyTheatres ?? []).filter((t) => !h.theatres.some((x) => x.id === t.id)), news = (id: string) => now?.updates.find((u) => u.theatre?.id === id);
      return <>
        <Section title="Places" show={places.length}><View>{places.map((p) => { const w = p.latest.find((x) => x.thumbUrl); return <Item key={p.id} title={p.name} text={!p.count && art ? `No ${art.toLowerCase()} from here yet` : words(p)} when={p.latest[0] && `New ${ago(p.latest[0].createdAt)}`} onPress={() => nav.push('Place', { id: p.id })} picture={w ? <Picture uri={w.thumbUrl!} style={SQUARE} /> : <View style={[SQUARE, { backgroundColor: C.soft }]} />} />; })}</View></Section>
        <Section title="Challenges" show={h.challenges.length} more={() => nav.navigate('Challenges')}><View>{h.challenges.slice(0, 3).map((c) => <Item key={c.id} title={c.title} text={c.theatre?.name ?? 'Open to everyone'} when={timing(c).replace(/^./, (x) => x.toUpperCase())} onPress={() => nav.push('Challenge', { id: c.id })} picture={c.covers[0] ? <Picture uri={c.covers[0]} style={SQUARE} /> : <Crest t={{ id: c.id, name: c.title, covers: [] }} size={72} />} />)}</View></Section>
        <Section title="Your theatres and clubs" show={h.theatres.length}><View>{h.theatres.map((t) => { const u = news(t.id); return <Item key={t.id} title={t.name} text={u?.body ?? plural(t.memberCount, 'member')} when={u && ago(u.createdAt)} onPress={() => nav.push('Theatre', { id: t.id })} picture={<Crest t={t} size={72} />} />; })}</View></Section>
        <Section title={now?.city ? `More in ${now.city}` : 'More theatres'} show={others.length}><View>{others.map((t) => <Item key={t.id} title={t.name} text={plural(t.memberCount, 'member')} onPress={() => nav.push('Theatre', { id: t.id })} picture={<Crest t={t} size={72} />} />)}</View></Section>
        {!places.length && !h.challenges.length && !h.theatres.length && !others.length && <Empty title="Quiet for now" tip="Theatres, clubs and challenges near you will show up here." />}
        <Button wide big look="quiet" label="See all theatres" onPress={() => nav.navigate('AllTheatres')} />
      </>;
    }}</Load></View></Page>
  );
}
