import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Check, Play, Plus } from 'lucide-react-native';
import type { Happenings, HomeSections } from '@kala/types';
import { ago, api, plural, useScreenQuery, useSession } from '../lib/app';
import { firstStepsHidden, hideFirstSteps } from '../lib/draft';
import { useNav } from '../lib/nav';
import { C, hang } from '../theme';
import { ChallengePanel, ChallengeRows, CollectionTile, Cover, PairTile, People, Rail, VideoTile, Wall } from '../components/cards';
import { ArtsNews, Happened, PostUpdate, Updates } from '../components/news';
import { Tile } from '../components/Logo';
import { Heading, T } from '../components/text';
import { Avatar, Button, Chip, Chips, Load, Page, Row, Section } from '../components/ui';
import { sentence } from './Activity';
import { LegalLinks } from './Landing';

const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const PALE = 'rgba(255,255,255,0.75)', RULE = 'rgba(255,255,255,0.15)';

export function Home() {
  const { data: me } = useSession(), nav = useNav();
  const q = useScreenQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() });
  const { data: now } = useScreenQuery({ queryKey: ['happenings', me?.id], queryFn: () => api.happenings() });
  const { data: videos } = useScreenQuery({ queryKey: ['videos', me?.id], queryFn: () => api.videos() });
  const discover = (tab: 'artists' | 'works' | 'collections') => nav.navigate('Start', { screen: 'Discover', params: { tab } });
  const theatres = () => nav.navigate('Start', { screen: 'Theatres' }), quiet = (text: string) => <T size={17} color={C.muted}>{text}</T>;
  return (
    <Page>
      <Heading size={32}>{greeting()}, {me?.displayName}</Heading>
      <Row style={{ marginTop: 16, marginBottom: 34 }}><Button icon={Plus} label="Share something" onPress={() => nav.push('Share')} /><Button look="quiet" icon={Play} label="Watch" onPress={() => nav.push('Watch')} /></Row>
      <Load q={q}>{(h) => { const only = h.theatres.length === 1 ? h.theatres[0]! : null; return <>
        <FirstSteps h={h} />
        <News now={now} admin={!!me?.isAdmin} />
        <ForYou />
        <Section title={h.challenges.length === 1 ? 'Challenge running now' : 'Challenges running now'} show={h.challenges.length} more={() => nav.navigate('Challenges')}>
          {h.challenges[0] && <ChallengePanel c={h.challenges[0]} />}
          {h.challenges.length > 1 && <View style={{ marginTop: 16 }}><ChallengeRows cs={h.challenges.slice(1, 4)} /></View>}
        </Section>
        {now && <>
          <Section title={only ? `At ${only.name}` : 'In your theatres and clubs'} show={h.theatres.length} more={only ? () => nav.push('Theatre', { id: only.id }) : theatres}>
            {!only && <View style={{ marginBottom: 10 }}><Chips>{h.theatres.slice(0, 5).map((t) => <Pressable key={t.id} accessibilityRole="link" onPress={() => nav.push('Theatre', { id: t.id })} style={{ minHeight: 44, maxWidth: '100%', justifyContent: 'center', borderRadius: 22, paddingHorizontal: 16, backgroundColor: C.ink }}><T w={500} color="#fff" numberOfLines={1}>{t.name}</T></Pressable>)}</Chips></View>}
            {now.activity.length ? <Happened items={now.activity.slice(0, 5)} inside={!!only} /> : quiet('Quiet for now. New work, challenges and members will show up here.')}
          </Section>
          {now.city ? <Section title={`Around ${now.city}`} show={1}>{now.around.length ? <Happened items={now.around.slice(0, 5)} /> : quiet('Nothing new outside your own theatres in the past two weeks.')}</Section>
            : <Section title="Around you" show={1}>{quiet('Add your city to see what’s happening nearby. You choose whether others see it.')}<Row style={{ marginTop: 14 }}><Button look="quiet" label="Add your city" onPress={() => nav.navigate('Settings')} /></Row></Section>}
        </>}
        <Trending h={h} now={now} />
        <Section title="From the arts world" show={now?.news.length ?? 0}>{now && <ArtsNews news={now.news.slice(0, 3)} />}</Section>
        <TheWall h={h} />
        <Section title="One work, answered with another" show={h.interpretations.length}><Rail width={310}>{h.interpretations.slice(0, 2).map((p) => <PairTile key={p.answer.id} pair={p} />)}</Rail></Section>
        <Section title="Now showing" show={videos?.length ?? 0} more={() => nav.push('Watch')}><Rail width={270}>{(videos ?? []).slice(0, 3).map((v) => <VideoTile key={v.id} v={v} />)}</Rail></Section>
        <Section title="People you might get along with" show={h.artists.length} more={() => discover('artists')}><People people={h.artists.slice(0, 3)} /></Section>
        <Section title="Collections you may love" show={h.collections.length} more={() => discover('collections')}><Rail width={270}>{h.collections.map((c, i) => <CollectionTile key={c.id} c={c} position={i} />)}</Rail></Section>
        <LegalLinks />
      </>; }}</Load>
    </Page>
  );
}

/** Announcements from the member's theatres and from KALA. Moderators post KALA's from here. */
function News({ now, admin }: { now?: Happenings; admin: boolean }) {
  const [open, setOpen] = useState<'update' | 'news' | null>(null);
  return (
    <Section title="News and updates" show={1}>
      <View style={{ borderRadius: 16, backgroundColor: C.surface, padding: 18 }}>
        {now && (now.updates.length ? <Updates updates={now.updates.slice(0, 3)} /> : <T size={17} color={C.muted}>No announcements yet. When your theatres or KALA have news, it’s here.</T>)}
        {admin && <Row style={{ marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderColor: C.line }}><Button look="soft" label="Post KALA news" onPress={() => setOpen('update')} /><Button look="quiet" label="Share arts news" onPress={() => setOpen('news')} /></Row>}
      </View>
      {open && <PostUpdate kind={open} onClose={() => setOpen(null)} />}
    </Section>
  );
}

/** The latest notifications. Looking at them here doesn't mark them as read; opening the full list does. */
function ForYou() {
  const { data: me } = useSession(), nav = useNav();
  const { data: ns } = useScreenQuery({ queryKey: ['notifications', me?.id], queryFn: () => api.notifications(), staleTime: 0 });
  return (
    <Section title="New for you" show={1} more={ns?.length ? () => nav.navigate('Notifications') : undefined}>
      {!ns?.length ? ns && <T size={17} color={C.muted}>When someone follows you or responds to your work, you’ll see it here.</T>
        : <View style={{ gap: 4 }}>{ns.slice(0, 4).map((n) => { const s = sentence(n); return (
          <Pressable key={n.id} accessibilityRole="link" onPress={() => s.go(nav)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, padding: 10, marginHorizontal: -10, backgroundColor: n.read ? 'transparent' : C.greenSoft }}>
            {n.actors[0] && <Avatar person={n.actors[0]} size={40} />}<View style={{ flex: 1 }}><T numberOfLines={2}>{s.text}</T><T size={15} color={C.muted}>{ago(n.createdAt)}</T></View>
          </Pressable>); })}</View>}
    </Section>
  );
}

function Trending({ h, now }: { h: HomeSections; now?: Happenings }) {
  const nav = useNav(), works = h.trending.slice(0, 4), tags = now?.tags ?? [], theatres = now?.busyTheatres ?? [];
  if (!works.length && !tags.length && !theatres.length) return null;
  return (
    <View style={{ marginBottom: 40, borderRadius: 22, backgroundColor: C.ink, padding: 20, gap: 24 }}>
      <Heading size={25} color="#fff">Trending this week</Heading>
      {works.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 }}>{works.map((w) => (
        <View key={w.id} style={{ width: '48%' }}>
          <Pressable accessibilityRole="link" accessibilityLabel={`${w.title} by ${w.owner.displayName}`} onPress={() => nav.push('Work', { id: w.id })}><View style={{ height: 160, borderRadius: 12, overflow: 'hidden' }}><Cover work={w} /></View><T w={600} color="#fff" numberOfLines={1} style={{ marginTop: 8 }}>{w.title}</T></Pressable>
          <T color={PALE} numberOfLines={1} onPress={() => nav.push('Profile', { username: w.owner.username })}>{w.owner.displayName}</T>
        </View>))}</View>}
      {theatres.length > 0 && <View><Heading size={18} color="#fff">Busiest theatres and clubs</Heading>{theatres.map((t, i) => <Pressable key={t.id} accessibilityRole="link" onPress={() => nav.push('Theatre', { id: t.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, borderTopWidth: i ? 1 : 0, borderColor: RULE }}><T color="#fff" numberOfLines={1} style={{ flex: 1 }}>{t.name}</T><T color={C.marigold}>{plural(t.memberCount, 'member')}</T></Pressable>)}</View>}
      {tags.length > 0 && <View style={{ gap: 12 }}><Heading size={18} color="#fff">What people are sharing and saving</Heading><Chips>{tags.map((t) => <Pressable key={t.tag} accessibilityRole="link" onPress={() => nav.navigate('Start', { screen: 'Discover', params: { tab: 'works', q: `#${t.tag}` } })} style={{ minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', paddingHorizontal: 16 }}><T color="#fff">#{t.tag}</T></Pressable>)}</Chips></View>}
    </View>
  );
}

/** One wall with several ways to look at it, so that the same work isn't repeated down the page. */
function TheWall({ h }: { h: HomeSections }) {
  const [chosen, setChosen] = useState('For you'), nav = useNav(), only = h.theatres.length === 1 ? h.theatres[0]! : null;
  const theatres = () => nav.navigate('Start', { screen: 'Theatres' });
  const views: { name: string; works: HomeSections['forYou']; more?: () => void }[] = [
    { name: 'For you', works: h.forYou, more: () => nav.navigate('Start', { screen: 'Discover', params: { tab: 'works' } }) },
    { name: only ? only.name : 'Your theatres', works: h.fromTheatres, more: only ? () => nav.push('Theatre', { id: only.id }) : theatres },
    { name: 'People you follow', works: h.following },
    { name: 'New members', works: h.newArtists },
  ].filter((v) => v.works.length);
  const now = views.find((v) => v.name === chosen) ?? views[0], first = h.theatres[0];
  if (!now) return (
    <View style={{ marginBottom: 40, borderRadius: 16, overflow: 'hidden', backgroundColor: C.surface }}>
      <View style={{ backgroundColor: '#231b52', alignItems: 'center' }}><Tile letter={1} size={170} /></View>
      <View style={{ padding: 22 }}><Heading size={25}>The stage is ready</Heading><T size={17} color={C.muted} style={{ marginTop: 6, marginBottom: 16 }}>New work will hang here as people share it. Go first, or bring in someone whose work you’d love to see.</T>
        <Row><Button label="Share the first work" onPress={() => nav.push('Share')} /><Button look="quiet" label={first ? 'Invite people to your theatre' : 'Open a theatre'} onPress={first ? () => nav.push('Theatre', { id: first.id }) : theatres} /></Row></View>
    </View>
  );
  return (
    <Section title="On the wall" show={1} more={now.more}>
      {views.length > 1 && <View style={{ marginBottom: 20 }}><Chips>{views.map((v) => <Chip key={v.name} label={v.name} on={v === now} onPress={() => setChosen(v.name)} />)}</Chips></View>}
      <Wall key={now.name} works={now.works} />
    </Section>
  );
}

/** For new members, until they've done all of it or put it away. Nothing here asks anyone to post. */
function FirstSteps({ h }: { h: HomeSections }) {
  const { data: me } = useSession(), nav = useNav(), [hidden, setHidden] = useState(true), id = me?.id;
  useEffect(() => { let on = true; if (id) firstStepsHidden(id).then((x) => { if (on) setHidden(x); }); return () => { on = false; }; }, [id]);
  const on = !!me && !hidden;
  const profile = useScreenQuery({ queryKey: ['profile', me?.username, id], queryFn: () => api.profile(me!.username), enabled: on });
  const mine = useScreenQuery({ queryKey: ['my-collections', id], queryFn: () => api.myCollections(), enabled: on });
  if (!on || !profile.data || !mine.data) return null;
  const discover = (tab: 'artists' | 'works') => () => nav.navigate('Start', { screen: 'Discover', params: { tab } });
  const steps: { letter: 0 | 1 | 2 | 3; done: boolean; title: string; text: string; go: () => void }[] = [
    { letter: 1, done: h.theatres.length > 0, title: 'Find your theatre', text: 'Your university, city or friends.', go: () => nav.navigate('Start', { screen: 'Theatres' }) },
    { letter: 0, done: profile.data.followingCount >= 3, title: 'Follow three people', text: 'Their new work comes to you.', go: discover('artists') },
    { letter: 3, done: mine.data.some((c) => c.count > 0), title: 'Collect a work you love', text: 'Start a list in your own order.', go: discover('works') },
  ];
  if (steps.every((s) => s.done)) return null;
  return (
    <View style={{ marginBottom: 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 12 }}><Heading size={25} style={{ flex: 1 }}>Settle in</Heading><T accessibilityRole="button" color={C.muted} onPress={() => { setHidden(true); hideFirstSteps(me.id); }} style={{ textDecorationLine: 'underline', paddingVertical: 8 }}>Hide this</T></View>
      <View style={{ gap: 12 }}>{steps.map((s) => (
        <Pressable key={s.title} accessibilityRole="link" onPress={s.go} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, padding: 12, backgroundColor: s.done ? C.greenSoft : C.surface }, !s.done && hang]}>
          <View style={{ width: 60, height: 60, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: C.green }}>{s.done ? <Check size={28} color="#fff" /> : <Tile letter={s.letter} size={60} />}</View>
          <View style={{ flex: 1 }}><T size={18} w={600}>{s.title}</T><T color={C.muted}>{s.done ? 'Done' : s.text}</T></View>
        </Pressable>))}</View>
    </View>
  );
}
