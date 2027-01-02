import { Children, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { AudioLines, Bookmark, Brush, Check, Heart, Layers, Lock, MessageCircle, Palette, Play, Star, TextQuote, Timer, Trophy, Vote } from 'lucide-react-native';
import { AI_LABELS, THEATRE_KINDS, type ArtistCard, type ChallengeCard, type CollectionCard, type Theatre, type TheatreCard, type VideoCard, type Win, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { credit } from '@kala/business-logic';
import { api, plural, takes, timing, useAct, useGate, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C, hang, tintOf } from '../theme';
import { Scrim } from './light';
import { Heading, T } from './text';
import { Avatar, Button, Picture, Pill, type Icon } from './ui';
import { CollectSheet } from './dialogs';

/** Wide and very tall pictures are cropped on walls, so that the name never covers the middle of a work. */
const ratio = (w: WorkCard) => (w.thumbUrl && w.width && w.height ? Math.min(1, Math.max(0.6, w.width / w.height)) : 1);

/** Fills the space it's given. `mini` is for places too small for words. */
export function Cover({ work, mini }: { work: WorkCard; mini?: boolean }) {
  const fill = { width: '100%', height: '100%' } as const, words = work.mediaKind === 'text';
  if (work.thumbUrl) return <Picture uri={work.thumbUrl} label={work.title} style={fill} />;
  if (mini) return <View accessible accessibilityLabel={work.title} style={[fill, s.centre, { backgroundColor: words ? C.main : C.teal }]}>{words ? <TextQuote size={28} color={C.night} /> : <AudioLines size={28} color="#fff" />}</View>;
  if (words) return <View style={[fill, { backgroundColor: '#fff6e2', padding: 14, overflow: 'hidden' }]}><T head size={15} color={C.night} numberOfLines={5}>{work.body}</T></View>;
  return <View style={[fill, { backgroundColor: C.teal, padding: 14, gap: 12 }]}><AudioLines size={30} color="#fff" /><T head size={18} color="#fff" numberOfLines={2}>{work.title}</T></View>;
}

export const Picked = ({ work }: { work: WorkCard }) => <Pill icon={Star}>{`Picked by ${work.theatre?.name ?? 'KALA'}`}</Pill>;

/** A picture on a wall, with only its name. Tapping it opens everything else. `height` is for works in a row. */
export function WorkTile({ work, height, below }: { work: WorkCard; height?: number; below?: (w: WorkCard) => ReactNode }) {
  const nav = useNav(), open = () => nav.push('Work', { id: work.id }), dark = work.mediaKind === 'text' && !work.thumbUrl, ai = work.ai && work.ai !== 'none' ? `. ${AI_LABELS[work.ai]}` : '';
  return (
    <View style={{ marginBottom: height ? 0 : 12 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`${work.title} by ${credit(work)}${ai}`} onPress={open} style={({ pressed }) => [s.frame, height ? { height } : { aspectRatio: ratio(work) }, { opacity: pressed ? 0.8 : 1 }]}><Cover work={work} />
        {work.thumbUrl && <Scrim from={0.5} strong={0.92} color="#1a1433" />}
        <View style={{ position: 'absolute', left: 13, right: 13, bottom: 11 }}>
          {work.thumbUrl && <T head size={height && height > 190 ? 18 : 15} color="#fff" numberOfLines={height && height > 190 ? 2 : 1} maxFontSizeMultiplier={1.15}>{work.title}</T>}
          <T size={13} color={dark ? '#4d4763' : C.deep} numberOfLines={1} maxFontSizeMultiplier={1.15}>{credit(work)}</T>{!!ai && <T size={13} color={dark ? '#4d4763' : C.deep} numberOfLines={1} maxFontSizeMultiplier={1.15}>{ai.slice(2)}</T>}
        </View>
        {(work.mediaKind === 'audio' || work.mediaKind === 'video') && work.thumbUrl && <View style={s.kind}>{work.mediaKind === 'audio' ? <AudioLines size={16} color="#fff" /> : <Play size={15} color="#fff" fill="#fff" />}</View>}
        {work.membersOnly && <View style={[s.kind, { right: undefined, left: 10 }]}><Lock size={14} color="#fff" /></View>}
      </Pressable>
      {work.picked && <View style={{ marginTop: 6 }}><Picked work={work} /></View>}
      {below?.(work)}
    </View>
  );
}

const Act = ({ icon: I, label, said, on, tint = C.main, onPress }: { icon: Icon; label: string; said: string; on?: boolean; tint?: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={said} accessibilityState={{ selected: !!on }} onPress={onPress} style={({ pressed }) => [s.act, { opacity: pressed ? 0.5 : 1 }]}><I size={25} color={on ? tint : C.ink} fill={on ? tint : 'none'} /><T size={13} w={500} color={on ? tint : C.ink} numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</T></Pressable>
);
/** The same four buttons wherever a work is shown large. */
export function Actions({ work: w, last }: { work: WorkCard; last?: { icon: Icon; label: string; onPress: () => void } }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), { data: me } = useSession(), [saving, setSaving] = useState(false), mine = w.ownerId === me?.id;
  return (
    <View style={{ flexDirection: 'row', marginHorizontal: -4 }}>
      <Act icon={Heart} on={w.liked} tint={C.coral} label={w.likeCount ? plural(w.likeCount, 'like') : 'Like'} said={`${w.liked ? 'Unlike' : 'Like'} ${w.title}, ${plural(w.likeCount, 'like')}`} onPress={() => gate(() => { if (!w.liked) track('like', {}); act(() => api.setLiked(w.id, !w.liked)); })} />
      {last ? <Act {...last} said={last.label} /> : <Act icon={MessageCircle} label="Comment" said={`Comment on ${w.title}`} onPress={() => nav.push('Work', { id: w.id, comment: true })} />}
      {!mine && <Act icon={Brush} label="Interpret" said={`Interpret ${w.title}`} onPress={() => gate(() => nav.push('Share', { interpret: w.id }))} />}
      <Act icon={Bookmark} on={w.collected} label={w.collected ? 'Collected' : 'Collect'} said={`Add ${w.title} to a collection`} onPress={() => gate(() => setSaving(true))} />
      {saving && <CollectSheet work={w} onClose={() => setSaving(false)} />}
    </View>
  );
}

/** A theatre's own picture, or its first letter in one of the logo's colours. */
export function Crest({ t, size, round }: { t: { id: string; name: string; covers: string[] }; size: number; round?: boolean }) {
  const shape = { width: size, height: size, borderRadius: round ? size / 2 : 14 }, [back, front] = tintOf(t.id);
  return t.covers[0] ? <Picture uri={t.covers[0]} style={shape} /> : <View style={[shape, s.centre, { backgroundColor: back }]}><T size={size * 0.42} w={700} color={front} maxFontSizeMultiplier={1}>{[...t.name][0]}</T></View>;
}
/** One theatre in a list. */
export function TheatreRow({ t, more }: { t: TheatreCard; more?: ReactNode }) {
  const nav = useNav();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: C.line }}>
      <Pressable accessibilityRole="link" onPress={() => nav.push('Theatre', { id: t.id })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }}>
        <Crest t={t} size={68} />
        <View style={{ flex: 1 }}><T size={18} w={600} numberOfLines={2}>{t.name}</T><T color={C.muted} numberOfLines={1}>{t.partOf ? `Club in ${t.partOf.name}` : place(t)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{t.visibility === 'members' && <Lock size={13} color={C.main} />}<T size={13} color={C.main}>{t.role === 'director' ? 'You’re a director' : t.role ? 'You’re a member' : plural(t.memberCount, 'member')}</T></View></View>
      </Pressable>{more}
    </View>
  );
}

/** A row that scrolls sideways, to the edges of the screen. */
export const Rail = ({ width, children }: { width: number; children: ReactNode }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 16 }}>{Children.map(children, (c) => <View style={{ width }}>{c}</View>)}</ScrollView>
);

/** Keeps the order first shown while the list stays on screen, even if a like or a follow changes the ranking. */
function useSteady<X extends { id: string }>(items: X[]): X[] {
  const seen = useRef(new Map<string, number>());
  for (const x of items) if (!seen.current.has(x.id)) seen.current.set(x.id, seen.current.size);
  return [...items].sort((a, b) => seen.current.get(a.id)! - seen.current.get(b.id)!);
}

const STEP = 20;
/** A list of works with the viewer's own in a place of their own, and everybody else's together. */
export function Apart({ works, ...p }: { works: WorkCard[]; all?: boolean; below?: (w: WorkCard) => ReactNode }) {
  const { data: me } = useSession(), mine = works.filter((w) => w.ownerId === me?.id), others = works.filter((w) => w.ownerId !== me?.id);
  if (!mine.length) return <Wall works={others} {...p} />;
  return <View style={{ gap: 28 }}><View style={{ gap: 12 }}><Heading size={21}>My uploads</Heading><Wall works={mine} {...p} /></View>{others.length > 0 && <View style={{ gap: 12 }}><Heading size={21}>From everyone else</Heading><Wall works={others} {...p} /></View>}</View>;
}
/** Two columns of works. Each one goes under whichever column is shorter. */
export function Wall({ works, all, below }: { works: WorkCard[]; /** Shows them all, for a list that loads more by itself. */ all?: boolean; below?: (w: WorkCard) => ReactNode }) {
  const list = useSteady(works), { width } = useWindowDimensions(), column = (width - 42) / 2;
  const [most, setMost] = useState(STEP);
  const sides: [WorkCard[], WorkCard[]] = [[], []], tall: [number, number] = [0, 0];
  for (const w of (all ? list : list.slice(0, most))) { const i = tall[0] <= tall[1] ? 0 : 1; sides[i].push(w); tall[i] += column / ratio(w) + 12; }
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 10 }}>{sides.map((side, i) => <View key={i} style={{ flex: 1, minWidth: 0 }}>{side.map((w) => <WorkTile key={w.id} work={w} below={below} />)}</View>)}</View>
      {!all && list.length > most && <Button look="quiet" label="Show more" onPress={() => setMost(most + STEP)} />}
    </>
  );
}
export const People = ({ people, onboarding }: { people: ArtistCard[]; onboarding?: boolean }) => <View style={{ gap: 12 }}>{useSteady(people).map((a, i) => <ArtistTile key={a.id} person={a} position={i} onboarding={onboarding} />)}</View>;

export function FollowButton({ person, source, look = 'soft', wide }: { wide?: boolean; person: ArtistCard; source: 'discover' | 'profile' | 'work' | 'onboarding'; look?: 'soft' | 'primary' }) {
  const { act } = useAct(), gate = useGate();
  return <Button label={person.following ? 'Following' : 'Follow'} look={person.following ? 'quiet' : look} style={wide && { flex: 1 }} onPress={() => gate(() => { if (!person.following) track('follow', { source }); act(() => api.setFollowing(person.id, !person.following)); })} />;
}

function ArtistTile({ person: p, position, onboarding }: { person: ArtistCard; position: number; onboarding?: boolean }) {
  const nav = useNav(), open = () => { track('recommendation_click', { kind: 'artist', position }); nav.push('Profile', { username: p.username }); }, covers = p.recentWorks.filter((w) => w.thumbUrl).slice(0, 3);
  return (
    <View style={{ gap: 14, borderRadius: 26, backgroundColor: C.surface, padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable accessibilityRole="link" onPress={open} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar person={p} size={60} /><View style={{ flex: 1 }}><T head size={18} numberOfLines={1}>{p.displayName}</T><T size={13} color={p.reasons[0] ? C.main : C.muted} numberOfLines={2}>{p.reasons[0] ?? [p.disciplines[0], p.city].filter(Boolean).join(', ')}</T></View></Pressable>
        <FollowButton person={p} source={onboarding ? 'onboarding' : 'discover'} look="primary" />
      </View>
      {covers.length > 0 && <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={open} style={{ flexDirection: 'row', gap: 4, height: 140, borderRadius: 16, overflow: 'hidden' }}>{covers.map((w) => <Picture key={w.id} uri={w.thumbUrl!} style={{ flex: 1, height: 140 }} />)}</Pressable>}
    </View>
  );
}

export function CollectionTile({ c, owner = true, position = 0 }: { c: CollectionCard; owner?: boolean; position?: number }) {
  const nav = useNav(), [first, ...rest] = c.covers;
  const open = () => { if (c.reason) track('recommendation_click', { kind: 'collection', position }); nav.push('Collection', { id: c.id }); };
  return (
    <View>
      <Pressable accessibilityRole="link" accessibilityLabel={c.title} onPress={open} style={[s.frame, hang, { borderRadius: 26, height: 236, flexDirection: 'row', gap: 4, backgroundColor: C.surface }]}>
        {first ? <Picture uri={first} style={{ flex: 2, height: 236 }} /> : <View style={[s.centre, { flex: 1, backgroundColor: C.soft }]}><Layers size={36} color={C.main} /></View>}
        {rest.length > 0 && <View style={{ flex: 1, gap: 4 }}>{rest.slice(0, 2).map((u, i) => <Picture key={i} uri={u} style={{ flex: 1 }} />)}</View>}
        <Scrim from={0.5} strong={0.94} color="#1a1433" />
        <View style={{ position: 'absolute', left: 18, right: 18, bottom: 15, flexDirection: 'row', alignItems: 'center', gap: 8 }}><T head size={21} color="#fff" numberOfLines={2} style={{ flexShrink: 1 }}>{c.title}</T>{!c.isPublic && <Lock size={16} color={C.deep} />}</View>
      </Pressable>
      <T color={C.muted} style={{ marginTop: 8, marginLeft: 4 }}>{plural(c.count, 'work')}{c.theatre ? owner && <>, curated by <T color={C.muted} onPress={() => nav.push('Theatre', { id: c.theatre!.id })}>{c.theatre.name}</T></> : owner && <>, ranked by <T color={C.muted} onPress={() => nav.push('Profile', { username: c.owner.username })}>{c.owner.displayName}</T></>}</T>
      {!!c.reason && <T size={13} color={C.main} style={{ marginLeft: 4 }}>{c.reason}</T>}
    </View>
  );
}
export const CollectionList = ({ cs, owner }: { cs: CollectionCard[]; owner?: boolean }) => <View style={{ gap: 28 }}>{cs.map((c, i) => <CollectionTile key={c.id} c={c} owner={owner} position={i} />)}</View>;

/** A challenge: its pictures, how long is left, its name, and one button. `inside` leaves out the name of the theatre it's in. */
export function ChallengePanel({ c, inside }: { c: ChallengeCard; inside?: boolean }) {
  const nav = useNav(), gate = useGate(), open = () => nav.push('Challenge', { id: c.id });
  return (
    <View style={[s.card, { backgroundColor: C.surface }]}>
      {c.covers.length > 0 && <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={open} style={{ height: 210, flexDirection: 'row', gap: 3 }}>{c.covers.slice(0, 2).map((u, i) => <Picture key={i} uri={u} style={{ flex: 1, height: 210 }} />)}</Pressable>}
      <View style={{ padding: 18, gap: 4 }}>
        <T w={500} color={C.main} numberOfLines={1}>{c.theatre && !inside ? `${c.theatre.name} challenge` : c.featured ? 'Challenge of the week' : 'Challenge'}, {timing(c)}</T>
        <Heading size={27} onPress={open} style={{ lineHeight: 32 }}>{c.title}</Heading>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          {c.canEnter && <Button look="primary" label={c.entered ? 'Add another' : 'Take part'} onPress={() => gate(() => nav.push('Share', { challenge: c.id }))} style={{ flex: 1 }} />}
          <Button look="quiet" label={c.entryCount ? `See ${plural(c.entryCount, 'answer')}` : 'Read more'} onPress={open} style={{ flex: 1  }} />
        </View>
      </View>
    </View>
  );
}
/** How much a challenge asks: its art forms, how long it takes, and what's enough. */
export const Ways = ({ c }: { c: ChallengeCard }) => (
  <View style={{ gap: 6 }}>{([[Palette, c.disciplines.length ? c.disciplines.join(', ') : 'Any art form'], [Timer, c.minutes ? takes(c.minutes) : ''], [Check, c.needs]] as const).filter(([, words]) => words).map(([I, words]) => <View key={words} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}><I size={18} color={C.main} /><T style={{ flex: 1 }}>{words}</T></View>)}</View>
);
/** One vote for each challenge. Voting again elsewhere moves it. */
export function VoteButton({ c, work, style }: { c: Pick<ChallengeCard, 'id' | 'voting' | 'canEnter' | 'myVote'>; work: WorkCard; style?: StyleProp<ViewStyle> }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), mine = c.myVote === work.id;
  if (!c.voting || !c.canEnter || [work.owner, ...work.makers].some((p) => p.id === me?.id)) return null;
  const vote = () => gate(async () => { if (await act(async () => { await api.castVote(c.id, mine ? null : work.id); return true; }, mine ? 'Vote taken back.' : c.myVote ? 'Your vote moved here.' : 'Voted. You can change it until voting closes.') && !mine) track('challenge_vote', {}); });
  return <Button look={mine ? 'primary' : 'quiet'} icon={Vote} label={mine ? 'Your vote' : 'Vote'} accessibilityLabel={mine ? `Take back your vote for ${work.title}` : `Vote for ${work.title}`} onPress={vote} style={style} />;
}
export const Chosen = ({ picked, votes, by }: { picked: boolean; votes: number | null; by?: string }) => <View style={{ gap: 5, marginTop: 5 }}>{votes !== null && <Pill icon={Trophy} bg={C.soft} color={C.main}>{`Audience’s choice, ${plural(votes, 'vote')}`}</Pill>}{picked && <Pill icon={Star}>{`Picked by ${by ?? 'KALA'}`}</Pill>}</View>;
/** Works chosen in challenges that are over. */
export const WinnerTile = ({ w }: { w: Win }) => <View><WorkTile work={{ ...w.work, picked: false }} height={210} /><Chosen picked={w.picked} votes={w.votes} by={w.work.theatre?.name} /><T size={13} color={C.muted} numberOfLines={1} style={{ marginTop: 4 }}>In {w.challenge.title}</T></View>;

export function ChallengeRows({ cs, inside }: { cs: ChallengeCard[]; inside?: boolean }) {
  const nav = useNav();
  return <View style={{ gap: 10 }}>{cs.map((c) => (
    <Pressable key={c.id} accessibilityRole="link" onPress={() => nav.push('Challenge', { id: c.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, backgroundColor: C.surface, padding: 14, minHeight: 88 }}>
      <View style={{ flex: 1 }}><T head size={18}>{c.title}</T><T color={C.muted}>{timing(c)}{c.theatre && !inside ? `, ${c.theatre.name}` : ''}{c.state === 'ended' ? `, ${plural(c.entryCount, 'entry', 'entries')}` : ''}</T></View>
      {c.covers[0] && <Picture uri={c.covers[0]} style={{ width: 66, height: 66, borderRadius: 16 }} />}
    </Pressable>))}</View>;
}

/** Opens the video on the big screen in Watch. */
export function VideoTile({ v }: { v: VideoCard }) {
  const nav = useNav(), open = () => nav.push('Watch', { v: v.id });
  return (
    <View>
      <Pressable accessibilityRole="link" accessibilityLabel={`Watch ${v.title}`} onPress={open} style={[s.frame, hang, { aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: C.surface }]}>{v.thumbUrl && <Picture uri={v.thumbUrl} style={{ width: '100%', height: '100%' }} />}<View style={s.kind}><Play size={15} color="#fff" /></View></Pressable>
      <T size={15} w={600} numberOfLines={1} onPress={open} style={{ marginTop: 9 }}>{v.title}</T>
      <T color={C.muted} numberOfLines={1}><T color={C.muted} onPress={() => nav.push('Profile', { username: v.owner.username })}>{credit(v)}</T>, {v.discipline.toLowerCase()}</T>
    </View>
  );
}

export const place = (t: Theatre) => [THEATRE_KINDS[t.kind], t.city].filter(Boolean).join(', ');
/** A small card that links to a work. */
export const WorkLink = ({ work, over, under }: { work: WorkCard; over?: string; under: string }) => {
  const nav = useNav();
  return (
    <Pressable accessibilityRole="link" onPress={() => nav.push('Work', { id: work.id })} style={s.link}>
      <View style={{ width: 76, height: 76, borderRadius: 8, overflow: 'hidden' }}><Cover work={work} mini /></View>
      <View style={{ flex: 1 }}>{!!over && <T color={C.deep}>{over}</T>}<T w={600} numberOfLines={2}>{work.title}</T><T color={C.deep}>{under}</T></View>
    </Pressable>
  );
};
export const Banner = ({ text, action, onPress, style }: { text: string; action: string; onPress: () => void; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ borderRadius: 16, padding: 22, gap: 14, marginBottom: 40, backgroundColor: C.soft, alignItems: 'flex-start' }, style]}><T size={15}>{text}</T><Button label={action} onPress={onPress} /></View>
);

const s = StyleSheet.create({
  act: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56, gap: 3 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  frame: { borderRadius: 20, overflow: 'hidden', backgroundColor: C.surface },
  card: { borderRadius: 26, overflow: 'hidden', backgroundColor: C.surface },
  kind: { position: 'absolute', right: 10, top: 10, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(18,14,36,0.8)' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, backgroundColor: C.soft, padding: 12 },
});
