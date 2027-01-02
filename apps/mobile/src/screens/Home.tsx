import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Bell, Check, ChevronDown, ChevronRight, Download, Info, Layers, MessageCircle, Play, Search, Sparkles, Trophy, Users, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INTERESTS, type ChallengeCard, type NotificationView, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, flip, onStage, plural, useAct, useScreenQuery, useSession } from '../lib/app';
import { newerVersion } from '../lib/backend';
import { firstStepsHidden, hideFirstSteps } from '../lib/draft';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { FirstSteps } from '../components/first';
import { Arts, setArt, useArt } from '../components/arts';
import { asPieces, canvases, Full, LEAST, Quilt, Young, type Piece } from '../components/canvas';
import { Cover, Crest } from '../components/cards';
import { Heading, T } from '../components/text';
import { ShowcaseTile } from '../components/together';
import { sentence } from './Activity';
import { Avatar, Button, Chip, Chips, IconButton, Load, Page, Sheet, type Icon } from '../components/ui';

const ALL = 'all', STEP = 2;
/** The living canvas: what a theatre's people made, day by day, as one artwork. */
export function Home({ chosen, onChoose, fresh }: { fresh?: string; chosen: string | null; onChoose: (id: string) => void }) {
  const { data: me } = useSession(), nav = useNav(), inset = useSafeAreaInsets(), [choosing, setChoosing] = useState(false);
  const { data: b } = useQuery({ queryKey: ['badges'], queryFn: () => api.badges(), refetchInterval: 30_000 });
  const home = useScreenQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() });
  const mine = home.data?.theatres ?? [], id = chosen ?? ALL, card = mine.find((t) => t.id === id);
  const theatre = useScreenQuery({ queryKey: ['theatre', id, me?.id], queryFn: () => api.theatre(id), enabled: !!home.data && id !== ALL });
  const mineToo = useScreenQuery({ queryKey: ['profile', me?.username, me?.id], queryFn: () => api.profile(me!.username), enabled: !!me });
  const { data: found } = useScreenQuery({ queryKey: ['d-works', me?.id, {}], queryFn: () => api.discoverWorks({}), enabled: !!me });
  const art = useArt();
  if (!me) return null;
  // Your own pieces have a row of their own, and the canvas is everybody else's.
  const own = (mineToo.data?.works ?? []).filter((w) => w.ownerId === me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), others = (ws: WorkCard[]) => ws.filter((w) => w.ownerId !== me.id);
  const everywhere = home.data && [...new Map(others([...onStage(home.data), ...(found ?? [])]).map((w) => [w.id, w])).values()], works = id === ALL ? everywhere : theatre.data && others(theatre.data.works), today = works && canvases(art ? works.filter((w) => w.discipline === art) : works)[0];
  const waiting = (b?.notifications ?? 0) + (me.isAdmin ? b?.reports ?? 0 : 0), letters = (b?.messages ?? 0) + (b?.requests ?? 0), choose = (to: string) => { setChoosing(false); onChoose(to); };
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: inset.top + (Platform.OS === 'web' ? 10 : 6), paddingBottom: 12, paddingLeft: 16, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${card?.name ?? 'All of KALA'}. Choose another canvas`} onPress={() => setChoosing(true)} style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Heading size={21} numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ flexShrink: 1 }}>{card?.name ?? 'All of KALA'}</Heading><ChevronDown size={22} color={C.ink} /></View>
          <T size={13} color={C.muted} numberOfLines={1} maxFontSizeMultiplier={1.15}>{today ? `${today.name}, ${plural(today.works.length, 'piece')}` : 'Today'}</T>
        </Pressable>
        <IconButton label={`Messages, ${letters} new`} icon={MessageCircle} badge={letters} onPress={() => nav.navigate('Messages')} />
        <IconButton label={`Activity, ${waiting} new`} icon={Bell} badge={waiting} onPress={() => nav.navigate('Notifications', { tab: 'you' })} />
        <Pressable accessibilityRole="button" accessibilityLabel="My page" onPress={() => nav.navigate('Me')} style={{ marginLeft: 6 }}><Avatar person={me} size={46} /></Pressable>
      </View>
      <Page bare key={fresh}>
        <Load q={home}>{(h) => id === ALL ? <Canvases key={id} own={own} works={everywhere ?? []} challenge={h.challenges[0]} fresh={fresh} /> : <Load q={theatre}>{(t) => <Canvases key={id} own={own} works={others(t.works)} name={t.name} onAll={() => choose(ALL)} challenge={t.challenges.find((c) => c.state === 'open') ?? h.challenges[0]} theatre={t.id} fresh={fresh} />}</Load>}</Load>
      </Page>
      {choosing && <Sheet title="Whose canvas?" onClose={() => setChoosing(false)}><View>
        {mine.map((t) => <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: t.id === id }} onPress={() => choose(t.id)} style={ROW}><Crest t={t} size={50} /><View style={{ flex: 1 }}><T size={18} w={600} numberOfLines={1}>{t.name}</T><T size={13} color={C.muted}>{t.partOf ? `Club in ${t.partOf.name}` : plural(t.memberCount, 'member')}</T></View>{t.id === id && <Check size={24} color={C.main} />}</Pressable>)}
        <Pressable accessibilityRole="button" accessibilityState={{ selected: id === ALL }} onPress={() => choose(ALL)} style={ROW}><View style={DOT}><Sparkles size={24} color={C.main} /></View><View style={{ flex: 1 }}><T size={18} w={600}>All of KALA</T></View>{id === ALL && <Check size={24} color={C.main} />}</Pressable>
        </View>
        {card && <Button wide big look="quiet" icon={Info} label={`About ${card.name}`} onPress={() => { setChoosing(false); nav.push('Theatre', { id: card.id }); }} />}
        <Button wide big icon={Search} label="Find a theatre" onPress={() => { setChoosing(false); nav.navigate('AllTheatres'); }} />
      </Sheet>}
    </View>
  );
}
const ROW = { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 70 } as const, DOT = { width: 50, height: 50, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' } as const;

function Canvases({ works: everything, own, challenge, theatre, name, onAll, fresh }: { name?: string; /** Leaves a theatre's canvas for everybody's. */ onAll?: () => void; /** The member's own, from everywhere. */ own: WorkCard[]; fresh?: string; works: WorkCard[]; challenge?: ChallengeCard; theatre?: string }) {
  const { width, height } = useWindowDimensions(), nav = useNav(), { data: me } = useSession(), [most, setMost] = useState(STEP), art = useArt(), works = art ? everything.filter((w) => w.discipline === art) : everything, all = canvases(works), inset = useSafeAreaInsets();
  // On a theatre's canvas, only its own.
  const { data: shows } = useScreenQuery({ queryKey: ['showcases', me?.id], queryFn: () => api.showcases() }), show = shows?.find((s) => !theatre || s.theatre?.id === theatre);
  const open = (p: Piece) => { if (p.kind === 'work') nav.push('Work', { id: p.work.id }); else if (p.kind === 'challenge') nav.push('Challenge', { id: p.challenge.id }); else nav.push('Share', theatre ? { theatre } : undefined); };
  const first = asPieces(all[0]?.works ?? []), young = all.length < 2 && works.length < LEAST && !(art && !works.length), mayAdd = !own.length, fits = challenge && (!art || !challenge.disciplines.length || challenge.disciplines.includes(art)) ? challenge : undefined;
  if (mayAdd) first.splice(Math.min(3, first.length), 0, { id: 'add', kind: 'add' }); // A space that's waiting, but never has to be filled.
  if (challenge && (!art || !challenge.disciplines.length || challenge.disciplines.includes(art))) first.splice(Math.min(8, first.length), 0, { id: `c-${challenge.id}`, kind: 'challenge', challenge });
  return (
    <View style={{ paddingBottom: inset.bottom + 110 }}>
      <Newer />
      <Latest />
      {own.length > 0 && <Mine works={own} fresh={fresh} />}
      {(art || new Set(everything.map((w) => w.discipline)).size > 1) && <Arts has={everything.map((w) => w.discipline)} style={{ marginLeft: 16, marginBottom: 12 }} />}
      {art && !works.length && <View style={{ paddingHorizontal: 16, paddingBottom: 18, gap: 12 }}><T size={15} color={C.muted}>No {art.toLowerCase()} on this canvas yet.</T><Button look="quiet" label="Show all arts" onPress={() => setArt(null)} /></View>}
      {onAll && !everything.length ? <View style={{ paddingHorizontal: 16, paddingBottom: 18, gap: 12 }}><T color={C.muted}>Nobody else has shared in {name} yet.</T><Button wide big label="See everyone on KALA" onPress={onAll} /></View> : young ? <Young under={<FirstSteps />} works={works} wide={width} high={height} mayAdd={mayAdd} challenge={fits} fresh={fresh} onOpen={open} /> : <Full under={<FirstSteps />} pieces={first} wide={width} high={height} fresh={fresh} onOpen={open} />}
      <View style={{ height: 18 }} />
      <AskInterests />
      {show && <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}><ShowcaseTile s={show} inside={!!theatre} /></View>}
      <More />
      {all.slice(1, most).map((c) => <View key={c.works[0]!.id} style={{ marginTop: 16 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: 16, marginBottom: 12 }}><Heading size={21} style={{ flex: 1 }}>{c.name}</Heading><T color={C.muted}>{plural(c.works.length, 'piece')}</T></View><Quilt pieces={asPieces(c.works)} wide={width} onOpen={open} /></View>)}
      {all.length > most && <View style={{ padding: 16, paddingTop: 24 }}><Button wide big look="quiet" label="See earlier canvases" onPress={() => setMost(most + STEP)} /></View>}
    </View>
  );
}

/** Joining doesn't ask for interests, so the canvas does, until they answer or put it away. */
function AskInterests() {
  const { data: me } = useSession(), { act } = useAct(), [picked, setPicked] = useState<string[]>([]), [open, setOpen] = useState(false), [hidden, setHidden] = useState(true), id = me?.id;
  useEffect(() => { let on = true; if (id) firstStepsHidden(`interests-${id}`).then((x) => { if (on) setHidden(x); }); return () => { on = false; }; }, [id]);
  if (!me || me.interests.length || hidden) return null;
  const away = () => { hideFirstSteps(`interests-${me.id}`); setHidden(true); };
  return <>
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 20, backgroundColor: C.surface, marginHorizontal: 16, marginBottom: 16, paddingRight: 6 }}><Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={{ flex: 1, padding: 16, gap: 2 }}><T head size={18}>What do you keep coming back to?</T></Pressable><IconButton label="Not now" icon={X} onPress={away} /></View>
    {open && <Sheet title="What do you keep coming back to?" tip="Choose a few, and KALA can introduce you to people who love the same things." onClose={() => setOpen(false)}><Chips>{INTERESTS.map((x) => <Chip key={x} label={x} on={picked.includes(x)} onPress={() => setPicked(flip(picked, x))} />)}</Chips><Button wide big disabled={!picked.length} label="Save" onPress={async () => { if (await act(async () => { await api.updateProfile({ interests: picked }); return true; }, 'Saved. Your suggestions will follow.')) setOpen(false); }} /></Sheet>}
  </>;
}
/** The member's own uploads, apart from everybody else's. */
function Mine({ works, fresh }: { works: WorkCard[]; fresh?: string }) {
  const nav = useNav();
  return <View style={{ marginBottom: 20 }}>
    <Pressable accessibilityRole="link" accessibilityLabel="My uploads. See them all" onPress={() => nav.navigate('Me')} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 16 }}><Heading size={21} style={{ flex: 1 }}>My uploads</Heading><T color={C.muted}>{plural(works.length, 'piece')}</T><ChevronRight size={20} color={C.muted} /></Pressable>
    {works[0]!.id === fresh && <T accessibilityLiveRegion="polite" color={C.main} style={{ paddingHorizontal: 16, paddingBottom: 8 }}>Your piece is up.</T>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>{works.slice(0, 12).map((w) => <Pressable key={w.id} accessibilityRole="link" accessibilityLabel={`${w.title}, yours`} onPress={() => nav.push('Work', { id: w.id })} style={{ width: 104, height: 104, borderRadius: 16, overflow: 'hidden', borderWidth: w.id === fresh ? 4 : 0, borderColor: C.main }}><Cover work={w} mini /></Pressable>)}</ScrollView>
    <Heading size={21} style={{ marginTop: 20, paddingHorizontal: 16 }}>From everyone else</Heading>
  </View>;
}
/** One line for each of your works, however many people responded to it. */
function gather(ns: NotificationView[], me?: string): NotificationView[] {
  const out: NotificationView[] = [];
  for (const n of ns) {
    const same = n.work?.ownerId === me && (n.kind === 'comment' || n.kind === 'like') ? out.find((x) => x.work?.id === n.work!.id && (x.kind === 'comment' || x.kind === 'like')) : undefined;
    if (!same) out.push({ ...n }); else { same.actors = [...new Map([...same.actors, ...n.actors].map((p) => [p.id, p])).values()]; if (same.kind === 'like') Object.assign(same, { kind: 'comment', text: n.text }); }
  }
  return out;
}
/** For the test version, which doesn't update by itself. */
function Newer() {
  const { data: file } = useQuery({ queryKey: ['newer'], queryFn: newerVersion, staleTime: 3_600_000 });
  if (!file) return null;
  return <Pressable accessibilityRole="link" onPress={() => { Linking.openURL(file).catch(() => {}); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, backgroundColor: C.main, padding: 14, marginHorizontal: 12, marginBottom: 12 }}><Download size={24} color={C.night} /><View style={{ flex: 1 }}><T size={15} w={700} color={C.night}>A newer KALA is ready</T><T size={13} color={C.night}>You stay signed in.</T></View><ChevronRight size={22} color={C.night} /></Pressable>;
}
/** What came back since the last visit, first thing on the way in. */
function Latest() {
  const { data: me } = useSession(), nav = useNav(), { act } = useAct(), q = useScreenQuery({ queryKey: ['notifications', me?.id], queryFn: () => api.notifications(), refetchInterval: 30_000 }), news = gather((q.data ?? []).filter((n) => !n.read), me?.id);
  if (!news.length) return null;
  return <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>{news.slice(0, 2).map((n) => { const s = sentence(n, me?.id), many = n.kind === 'comment' && n.work?.ownerId === me?.id && n.actors.length > 1; return (
    <Pressable key={n.id} accessibilityRole="link" onPress={() => { track('notification_open', { type: n.kind }); act(() => api.markNotificationsRead()); s.go(nav); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, backgroundColor: C.soft, padding: 12 }}>{n.actors[0] && <Avatar person={n.actors[0]} size={44} />}<T size={15} numberOfLines={3} style={{ flex: 1 }}>{many ? <><T size={15} w={700}>{plural(n.actors.length, 'person', 'people')}</T> responded to {n.work!.title === 'Untitled' ? 'your piece' : `“${n.work!.title}”`}</> : s.text}</T><ChevronRight size={22} color={C.main} /></Pressable>); })}
    {news.length > 2 && <Button look="bare" wide label={`See all ${news.length}`} onPress={() => nav.navigate('Notifications', { tab: 'you' })} />}</View>;
}
/** The other ways to enjoy KALA, always in the same place. */
function More() {
  const nav = useNav(), ways: [string, Icon, string, () => void][] = [['Watch', Play, '#ff7d66', () => nav.navigate('Watch')], ['Challenges', Trophy, '#f6b022', () => nav.navigate('Challenges')], ['Collections', Layers, '#b79bff', () => nav.navigate('Discover', { tab: 'collections' })], ['People', Users, '#4fc9c0', () => nav.navigate('Meet')]];
  return <View style={{ flexDirection: 'row', paddingHorizontal: 8, paddingTop: 6, paddingBottom: 14 }}>{ways.map(([label, I, tint, go]) => <Pressable key={label} accessibilityRole="button" onPress={go} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, opacity: pressed ? 0.6 : 1 })}><View style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface }}><I size={25} color={tint} /></View><T size={13} w={500} color={C.deep} numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</T></Pressable>)}</View>;
}

