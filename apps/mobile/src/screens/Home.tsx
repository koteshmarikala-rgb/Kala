import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { ChevronRight, Megaphone, Plus, X } from 'lucide-react-native';
import type { ArtistCard, HomeSections, WorkCard } from '@kala/types';
import { ago, api, useScreenQuery, useSession } from '../lib/app';
import { firstStepsHidden, hideFirstSteps } from '../lib/draft';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { ChallengePanel, Crest, FollowButton, Post } from '../components/cards';
import { Tile } from '../components/Logo';
import { T } from '../components/text';
import { Avatar, Button, Empty, IconButton, Load, Page } from '../components/ui';

const STEP = 8;
/** New work from the member's own theatres and people first, then what suits their taste. */
const line = (h: HomeSections): WorkCard[] => {
  const near = [...h.fromTheatres, ...h.following].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...new Map([...near, ...h.forYou, ...h.newArtists, ...h.trending].map((w) => [w.id, w])).values()];
};

/** One feed: your theatres, then large works to scroll through. News and activity are behind the bell. */
export function Home() {
  const { data: me } = useSession();
  const q = useScreenQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() });
  return <Page><Load q={q}>{(h) => <Feed h={h} />}</Load></Page>;
}

function Feed({ h }: { h: HomeSections }) {
  const { data: me } = useSession(), nav = useNav(), [most, setMost] = useState(STEP), seen = useRef(new Map<string, number>());
  const { data: now } = useScreenQuery({ queryKey: ['happenings', me?.id], queryFn: () => api.happenings() });
  // A like changes what's suggested. What's already on screen stays where it is.
  for (const w of line(h)) if (!seen.current.has(w.id)) seen.current.set(w.id, seen.current.size);
  const works = line(h).sort((a, b) => seen.current.get(a.id)! - seen.current.get(b.id)!), notice = now?.updates[0], challenge = h.challenges.find((c) => !c.entered) ?? h.challenges[0];
  return (
    <>
      <MyTheatres h={h} />
      {notice && <Pressable accessibilityRole="link" onPress={() => nav.navigate('Notifications', { tab: 'news' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, backgroundColor: '#fdf1d3', padding: 14, marginBottom: 16 }}>
        <Megaphone size={24} color={C.ink} /><View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{notice.theatre?.name ?? 'KALA'}, {ago(notice.createdAt)}</T><T numberOfLines={1}>{notice.body}</T></View><ChevronRight size={20} color={C.muted} />
      </Pressable>}
      {works.slice(0, most).map((w, i) => <View key={w.id}><Post work={w} />{!i && <NextStep h={h} />}{i === 1 && challenge && <View style={{ marginTop: 8, marginBottom: 20 }}><ChallengePanel c={challenge} /></View>}{i === 3 && h.artists.length > 0 && <Meet people={h.artists} />}</View>)}
      {!works.length && <NextStep h={h} />}
      {works.length < 2 && challenge && <ChallengePanel c={challenge} />}
      {!works.length ? <View style={{ marginTop: 16 }}><Empty title="Nothing here yet" action={<Button label="Share something" onPress={() => nav.navigate('Start', { screen: 'Create' })} />}>Be the first to share a picture, a song or a few words.</Empty></View>
        : works.length > most ? <Button look="quiet" wide label="Show more" onPress={() => setMost(most + STEP)} style={{ marginTop: 8 }} />
          : <View style={{ paddingVertical: 24, gap: 12, alignItems: 'center' }}><T color={C.muted}>You’ve seen everything new.</T><Button look="quiet" label="Discover more" onPress={() => nav.navigate('Start', { screen: 'Discover', params: { tab: 'works' } })} /></View>}
    </>
  );
}

/** Round pictures of the theatres and clubs the member belongs to. */
function MyTheatres({ h }: { h: HomeSections }) {
  const nav = useNav(), name = (text: string) => <T size={13} w={500} center numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ width: 78, marginTop: 6 }}>{text}</T>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: -8, marginBottom: 16 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 6 }}>
      {h.theatres.map((t) => <Pressable key={t.id} accessibilityRole="link" accessibilityLabel={t.name} onPress={() => nav.push('Theatre', { id: t.id })} style={{ alignItems: 'center' }}><View style={{ borderRadius: 40, borderWidth: 3, borderColor: '#f6b022', padding: 3 }}><Crest t={t} size={62} round /></View>{name(t.name)}</Pressable>)}
      <Pressable accessibilityRole="link" accessibilityLabel="Find a theatre" onPress={() => nav.navigate('Start', { screen: 'Theatres' })} style={{ alignItems: 'center' }}><View style={{ width: 74, height: 74, borderRadius: 37, borderWidth: 2, borderStyle: 'dashed', borderColor: C.edge, alignItems: 'center', justifyContent: 'center' }}><Plus size={26} color={C.green} /></View>{name('Find more')}</Pressable>
    </ScrollView>
  );
}

/** People to follow, small enough to swipe past. */
function Meet({ people }: { people: ArtistCard[] }) {
  const nav = useNav();
  return (
    <View style={{ marginTop: 10, marginBottom: 24 }}>
      <T size={18} w={600} style={{ marginBottom: 12 }}>People you might like</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>{people.slice(0, 8).map((p) => (
        <View key={p.id} style={{ width: 164, borderRadius: 16, backgroundColor: C.surface, padding: 16, alignItems: 'center', gap: 10 }}>
          <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: p.username })} style={{ alignItems: 'center', gap: 8 }}><Avatar person={p} size={80} /><View><T center w={600} numberOfLines={1}>{p.displayName}</T><T center size={14} color={C.muted} numberOfLines={1}>{p.disciplines[0] ?? p.city}</T></View></Pressable>
          <FollowButton person={p} source="discover" look="primary" />
        </View>))}</ScrollView>
    </View>
  );
}

/** For new members: the next useful thing, one at a time, until it's all done or put away. Never asks anyone to post. */
function NextStep({ h }: { h: HomeSections }) {
  const { data: me } = useSession(), nav = useNav(), [hidden, setHidden] = useState(true), id = me?.id;
  useEffect(() => { let on = true; if (id) firstStepsHidden(id).then((x) => { if (on) setHidden(x); }); return () => { on = false; }; }, [id]);
  const on = !!me && !hidden;
  const profile = useScreenQuery({ queryKey: ['profile', me?.username, id], queryFn: () => api.profile(me!.username), enabled: on });
  const mine = useScreenQuery({ queryKey: ['my-collections', id], queryFn: () => api.myCollections(), enabled: on });
  if (!on || !profile.data || !mine.data) return null;
  const discover = (tab: 'artists' | 'works') => () => nav.navigate('Start', { screen: 'Discover', params: { tab } });
  const steps: { letter: 0 | 1 | 2 | 3; done: boolean; title: string; text: string; go: () => void }[] = [
    { letter: 1, done: h.theatres.length > 0, title: 'Find your theatre', text: 'Your university, city or friends', go: () => nav.navigate('Start', { screen: 'Theatres' }) },
    { letter: 0, done: profile.data.followingCount >= 3, title: 'Follow three people', text: 'Their new work comes to you', go: discover('artists') },
    { letter: 3, done: mine.data.some((c) => c.count > 0), title: 'Collect a work you love', text: 'Keep it in your own list', go: discover('works') },
  ], next = steps.find((s) => !s.done);
  if (!next) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: C.surface, marginTop: 4, marginBottom: 16 }}>
      <Pressable accessibilityRole="link" onPress={next.go} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10 }}><View style={{ borderRadius: 10, overflow: 'hidden' }}><Tile letter={next.letter} size={52} /></View><View style={{ flex: 1 }}><T size={17} w={600}>{next.title}</T><T size={15} color={C.muted}>{next.text}</T></View></Pressable>
      <IconButton label="Hide this" icon={X} color={C.muted} onPress={() => { setHidden(true); hideFirstSteps(me.id); }} />
    </View>
  );
}
