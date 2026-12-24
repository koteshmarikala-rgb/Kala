import { Children, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { AudioLines, Bookmark, Brush, Heart, Layers, Lock, MessageCircle, Play, Star, TextQuote } from 'lucide-react-native';
import { THEATRE_KINDS, type ArtistCard, type ChallengeCard, type CollectionCard, type InterpretationPair, type Theatre, type TheatreCard, type VideoCard, type WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, plural, timing, useAct, useGate, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C, hang } from '../theme';
import { Go, Heading, T } from './text';
import { Avatar, Button, Founding, Picture, Pill, Row, type Icon } from './ui';
import { CollectSheet, ConnectSheet } from './dialogs';

/** Very tall or wide pictures are cropped on walls, so that one work can't push the rest away. */
const ratio = (w: WorkCard) => (w.thumbUrl && w.width && w.height ? Math.min(2, Math.max(0.5, w.width / w.height)) : 1);

/** Fills the space it's given. `mini` is for places too small for words. */
export function Cover({ work, mini }: { work: WorkCard; mini?: boolean }) {
  const fill = { width: '100%', height: '100%' } as const, words = work.mediaKind === 'text';
  if (work.thumbUrl) return <Picture uri={work.thumbUrl} label={work.title} style={fill} />;
  if (mini) return <View accessible accessibilityLabel={work.title} style={[fill, s.centre, { backgroundColor: words ? C.marigold : C.green }]}>{words ? <TextQuote size={28} color={C.ink} /> : <AudioLines size={28} color="#fff" />}</View>;
  if (words) return <View style={[fill, { backgroundColor: C.surface, padding: 14, overflow: 'hidden' }]}><T size={15} numberOfLines={6}>{work.body}</T></View>;
  return <View style={[fill, { backgroundColor: C.green, padding: 14, justifyContent: 'space-between' }]}><AudioLines size={28} color="#fff" /><T size={18} w={600} color="#fff" numberOfLines={3}>{work.title}</T></View>;
}

export function LikeButton({ work }: { work: WorkCard }) {
  const { act } = useAct(), gate = useGate();
  const toggle = () => gate(() => { if (!work.liked) track('like', {}); act(() => api.setLiked(work.id, !work.liked)); });
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: work.liked }} accessibilityLabel={`${work.liked ? 'Unlike' : 'Like'} ${work.title}, ${plural(work.likeCount, 'like')}`} onPress={toggle} style={s.like}>
      <Heart size={20} color={work.liked ? C.terracotta : C.ink} fill={work.liked ? C.terracotta : 'none'} />{work.likeCount > 0 && <T size={15}>{work.likeCount}</T>}
    </Pressable>
  );
}
export const Picked = ({ work }: { work: WorkCard }) => <Pill icon={Star}>{`Picked by ${work.theatre?.name ?? 'KALA'}`}</Pill>;

/** A picture on a wall, with only its name. Tapping it opens everything else. `height` is for works in a row. */
export function WorkTile({ work, height, below }: { work: WorkCard; height?: number; below?: (w: WorkCard) => ReactNode }) {
  const nav = useNav(), open = () => nav.push('Work', { id: work.id });
  return (
    <View style={{ marginBottom: height ? 0 : 20 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`${work.title} by ${work.owner.displayName}`} onPress={open}>
        <View style={[s.frame, height ? { height } : { aspectRatio: ratio(work) }]}><Cover work={work} />
          {(work.mediaKind === 'audio' || work.mediaKind === 'video') && work.thumbUrl && <View style={s.kind}>{work.mediaKind === 'audio' ? <AudioLines size={16} color="#fff" /> : <Play size={15} color="#fff" />}</View>}
          {work.membersOnly && <View style={[s.kind, { right: undefined, left: 8 }]}><Lock size={14} color="#fff" /></View>}</View>
        <T w={600} numberOfLines={1} style={{ marginTop: 7 }}>{work.title}</T>
        <T size={15} color={C.muted} numberOfLines={1}>{work.owner.displayName}</T>
      </Pressable>
      {work.picked && <View style={{ marginTop: 5 }}><Picked work={work} /></View>}
      {below?.(work)}
    </View>
  );
}

const Act = ({ icon: I, label, said, on, tint = C.green, onPress }: { icon: Icon; label: string; said: string; on?: boolean; tint?: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={said} accessibilityState={{ selected: !!on }} onPress={onPress} style={({ pressed }) => [s.act, { opacity: pressed ? 0.5 : 1 }]}><I size={25} color={on ? tint : C.ink} fill={on ? tint : 'none'} /><T size={13} w={500} color={on ? tint : C.ink} numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</T></Pressable>
);
/** The same four buttons wherever a work is shown large. */
export function Actions({ work: w, last }: { work: WorkCard; last?: { icon: Icon; label: string; onPress: () => void } }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), { data: me } = useSession(), [saving, setSaving] = useState(false), mine = w.ownerId === me?.id;
  return (
    <View style={{ flexDirection: 'row', marginHorizontal: -4 }}>
      <Act icon={Heart} on={w.liked} tint="#d64530" label={w.likeCount ? plural(w.likeCount, 'like') : 'Like'} said={`${w.liked ? 'Unlike' : 'Like'} ${w.title}, ${plural(w.likeCount, 'like')}`} onPress={() => gate(() => { if (!w.liked) track('like', {}); act(() => api.setLiked(w.id, !w.liked)); })} />
      {last ? <Act {...last} said={last.label} /> : <Act icon={MessageCircle} label="Comment" said={`Comment on ${w.title}`} onPress={() => nav.push('Work', { id: w.id, comment: true })} />}
      {!mine && <Act icon={Brush} label="Interpret" said={`Interpret ${w.title}`} onPress={() => gate(() => nav.push('Share', { interpret: w.id }))} />}
      <Act icon={Bookmark} on={w.collected} label={w.collected ? 'Collected' : 'Collect'} said={`Add ${w.title} to a collection`} onPress={() => gate(() => setSaving(true))} />
      {saving && <CollectSheet work={w} onClose={() => setSaving(false)} />}
    </View>
  );
}

/** One work in the feed on Home: who, the picture from edge to edge, four buttons, a few words. */
export function Post({ work: w }: { work: WorkCard }) {
  const nav = useNav(), open = () => (w.mediaKind === 'video' ? nav.push('Watch', { v: w.id }) : nav.push('Work', { id: w.id })), plays = w.mediaKind === 'video' || w.mediaKind === 'audio';
  return (
    <View style={s.post}>
      <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: w.owner.username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16 }}>
        <Avatar person={w.owner} size={44} /><View style={{ flex: 1 }}><T size={17} w={600} numberOfLines={1}>{w.owner.displayName}</T><T size={14} color={C.muted} numberOfLines={1}>{ago(w.createdAt)}{w.theatre ? `, at ${w.theatre.name}` : ''}</T></View>
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel={`${plays ? 'Play ' : ''}${w.title} by ${w.owner.displayName}`} onPress={open}>
        {w.mediaKind === 'text' && !w.thumbUrl ? <View style={{ backgroundColor: '#fdf1d3', paddingHorizontal: 28, paddingVertical: 36 }}><T size={21} style={{ lineHeight: 33 }} numberOfLines={9}>{w.body}</T></View>
          : <View style={{ aspectRatio: Math.min(1.7, Math.max(0.85, ratio(w))), backgroundColor: C.line }}><Cover work={w} />{plays && <View style={[StyleSheet.absoluteFill, s.centre]}><View style={[s.centre, { width: 68, height: 68, borderRadius: 34, backgroundColor: 'rgba(32,32,31,0.72)' }]}><Play size={30} color="#fff" fill="#fff" /></View></View>}</View>}
      </Pressable>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 }}>
        <Actions work={w} />
        <T size={18} w={600} onPress={open} style={{ marginTop: 6 }}>{w.title}</T>
        {!!w.description && <T color={C.muted} numberOfLines={2}>{w.description}</T>}
        {w.interprets && <T size={15} color={C.muted}>Interprets <Go size={15} onPress={() => nav.push('Work', { id: w.interprets!.id })}>{w.interprets.title}</Go> by {w.interprets.by}</T>}
      </View>
    </View>
  );
}

const TINTS = [['#e5432d', '#fff'], ['#231b52', '#fff'], ['#f6b022', '#20201f'], ['#0b7f7a', '#fff']] as const;
/** A theatre's own picture, or its first letter in one of the logo's colours. */
export function Crest({ t, size, round }: { t: { id: string; name: string; covers: string[] }; size: number; round?: boolean }) {
  const shape = { width: size, height: size, borderRadius: round ? size / 2 : 14 }, [back, front] = TINTS[[...t.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 4]!;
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{t.visibility === 'members' && <Lock size={13} color={C.green} />}<T size={15} color={C.green}>{t.role === 'director' ? 'You’re a director' : t.role ? 'You’re a member' : plural(t.memberCount, 'member')}</T></View></View>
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
/** Two columns of works. Each one goes under whichever column is shorter. */
export function Wall({ works, below }: { works: WorkCard[]; below?: (w: WorkCard) => ReactNode }) {
  const list = useSteady(works), { width } = useWindowDimensions(), column = (width - 46) / 2;
  const [most, setMost] = useState(STEP);
  const sides: [WorkCard[], WorkCard[]] = [[], []], tall: [number, number] = [0, 0];
  for (const w of list.slice(0, most)) { const i = tall[0] <= tall[1] ? 0 : 1; sides[i].push(w); tall[i] += column / ratio(w) + 120; }
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 14 }}>{sides.map((side, i) => <View key={i} style={{ flex: 1, minWidth: 0 }}>{side.map((w) => <WorkTile key={w.id} work={w} below={below} />)}</View>)}</View>
      {list.length > most && <Button look="quiet" label="Show more" onPress={() => setMost(most + STEP)} />}
    </>
  );
}
export const People = ({ people, onboarding }: { people: ArtistCard[]; onboarding?: boolean }) => <View style={{ gap: 18 }}>{useSteady(people).map((a, i) => <ArtistTile key={a.id} person={a} position={i} onboarding={onboarding} />)}</View>;

export function FollowButton({ person, source, look = 'soft', wide }: { wide?: boolean; person: ArtistCard; source: 'discover' | 'profile' | 'work' | 'onboarding'; look?: 'soft' | 'primary' }) {
  const { act } = useAct(), gate = useGate();
  return <Button label={person.following ? 'Following' : 'Follow'} look={person.following ? 'quiet' : look} style={wide && { flex: 1 }} onPress={() => gate(() => { if (!person.following) track('follow', { source }); act(() => api.setFollowing(person.id, !person.following)); })} />;
}

function ArtistTile({ person: p, position, onboarding }: { person: ArtistCard; position: number; onboarding?: boolean }) {
  const { act } = useAct(), gate = useGate(), nav = useNav();
  const [connecting, setConnecting] = useState(false);
  const covers = p.recentWorks.filter((w) => w.thumbUrl).slice(0, 3);
  const open = () => { track('recommendation_click', { kind: 'artist', position }); nav.push('Profile', { username: p.username }); };
  return (
    <View style={[s.card, hang]}>
      <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={open} style={{ height: 150, flexDirection: 'row', gap: 2, backgroundColor: C.greenSoft }}>{covers.map((w, i) => <Picture key={w.id} uri={w.thumbUrl!} style={{ flex: i ? 1 : 1.4, height: 150 }} />)}</Pressable>
      <View style={{ padding: 18, gap: 10 }}>
        <Pressable accessibilityRole="link" onPress={open} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar person={p} size={46} /><View style={{ flex: 1 }}><T size={18} w={600} numberOfLines={1}>{p.displayName}</T><T color={C.muted} numberOfLines={1}>{[p.disciplines[0], p.city].filter(Boolean).join(', ')}</T></View></Pressable>
        {p.isFounding && <Founding />}
        {p.reasons[0] ? <T color={C.green}>{p.reasons[0]}</T> : !!p.bio && <T color={C.muted} numberOfLines={2}>{p.bio}</T>}
        <Row><FollowButton person={p} source={onboarding ? 'onboarding' : 'discover'} />
          {p.connection === 'none' ? <Button look="bare" label="Connect" onPress={() => gate(() => setConnecting(true))} /> : p.connection === 'incoming' ? <Button look="bare" label="Answer request" onPress={() => nav.navigate('Connections')} /> : <T color={C.muted} style={{ paddingHorizontal: 12 }}>{p.connection === 'connected' ? 'Connected' : 'Request sent'}</T>}
        </Row>
        {p.reasons.length > 0 && !onboarding && <T accessibilityRole="button" size={15} color={C.muted} onPress={() => act(() => api.notInterested(p.id), `You’ll see less like ${p.displayName}.`)} style={{ textDecorationLine: 'underline', paddingVertical: 8 }}>Not interested</T>}
      </View>
      {connecting && <ConnectSheet person={p} source="discover" onClose={() => setConnecting(false)} />}
    </View>
  );
}

export function CollectionTile({ c, owner = true, position = 0 }: { c: CollectionCard; owner?: boolean; position?: number }) {
  const nav = useNav(), [first, ...rest] = c.covers;
  const open = () => { if (c.reason) track('recommendation_click', { kind: 'collection', position }); nav.push('Collection', { id: c.id }); };
  return (
    <View>
      <Pressable accessibilityRole="link" accessibilityLabel={c.title} onPress={open} style={[s.frame, hang, { borderRadius: 12, height: 210, flexDirection: 'row', gap: 4, backgroundColor: C.surface }]}>
        {first ? <Picture uri={first} style={{ flex: 2, height: 210 }} /> : <View style={[s.centre, { flex: 1, backgroundColor: C.greenSoft }]}><Layers size={36} color={C.green} /></View>}
        {rest.length > 0 && <View style={{ flex: 1, gap: 4 }}>{rest.slice(0, 2).map((u, i) => <Picture key={i} uri={u} style={{ flex: 1 }} />)}</View>}
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}><T size={18} w={600} onPress={open} style={{ flexShrink: 1 }}>{c.title}</T>{!c.isPublic && <Lock size={15} color={C.muted} />}</View>
      <T color={C.muted}>{plural(c.count, 'work')}{owner && <>, ranked by <T color={C.muted} onPress={() => nav.push('Profile', { username: c.owner.username })}>{c.owner.displayName}</T></>}</T>
      {!!c.reason && <T size={15} color={C.green}>{c.reason}</T>}
    </View>
  );
}
export const CollectionList = ({ cs, owner }: { cs: CollectionCard[]; owner?: boolean }) => <View style={{ gap: 28 }}>{cs.map((c, i) => <CollectionTile key={c.id} c={c} owner={owner} position={i} />)}</View>;

/** A challenge: its pictures, how long is left, its name, and one button. `inside` leaves out the name of the theatre it's in. */
export function ChallengePanel({ c, inside }: { c: ChallengeCard; inside?: boolean }) {
  const nav = useNav(), gate = useGate(), open = () => nav.push('Challenge', { id: c.id });
  return (
    <View style={[s.card, { backgroundColor: '#fbe3da' }]}>
      {c.covers.length > 0 && <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={open} style={{ height: 150, flexDirection: 'row', gap: 3 }}>{c.covers.slice(0, 2).map((u, i) => <Picture key={i} uri={u} style={{ flex: 1, height: 150 }} />)}</Pressable>}
      <View style={{ padding: 18, gap: 4 }}>
        <T w={500} color="#9c3c1e" numberOfLines={1}>{c.theatre && !inside ? `${c.theatre.name} challenge` : 'Challenge'}, {timing(c)}</T>
        <Heading size={24} onPress={open}>{c.title}</Heading>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          {c.canEnter && <Button look="ink" label={c.entered ? 'Add another' : 'Take part'} onPress={() => gate(() => nav.push('Share', { challenge: c.id }))} style={{ flex: 1 }} />}
          <Button look="quiet" label={c.entryCount ? `See ${plural(c.entryCount, 'answer')}` : 'Read more'} onPress={open} style={{ flex: 1, borderColor: C.surface }} />
        </View>
      </View>
    </View>
  );
}
export function ChallengeRows({ cs, inside }: { cs: ChallengeCard[]; inside?: boolean }) {
  const nav = useNav();
  return <View style={{ borderTopWidth: 1, borderColor: C.line }}>{cs.map((c) => (
    <Pressable key={c.id} accessibilityRole="link" onPress={() => nav.push('Challenge', { id: c.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderColor: C.line }}>
      <View style={{ flex: 1 }}><T size={19} w={600}>{c.title}</T><T color={C.muted}>{timing(c)}{c.theatre && !inside ? `, ${c.theatre.name}` : ''}{c.state === 'ended' ? `, ${plural(c.entryCount, 'entry', 'entries')}` : ''}</T></View>
      {c.covers[0] && <Picture uri={c.covers[0]} style={{ width: 62, height: 62, borderRadius: 4 }} />}
    </Pressable>))}</View>;
}

/** A work beside the one that answers it. */
export function PairTile({ pair: { original, answer } }: { pair: InterpretationPair }) {
  const nav = useNav();
  const half = (w: WorkCard) => <Pressable accessibilityRole="link" accessibilityLabel={w.title} onPress={() => nav.push('Work', { id: w.id })} style={{ flex: 1, height: 220 }}><Cover work={w} /></Pressable>;
  return (
    <View>
      <View style={[s.frame, hang, { flexDirection: 'row', gap: 4 }]}>{half(original)}{half(answer)}</View>
      <T size={18} w={600} style={{ marginTop: 10 }}>{original.discipline === answer.discipline ? original.discipline : `${original.discipline}, answered with ${answer.discipline.toLowerCase()}`}</T>
      <T color={C.muted}><T onPress={() => nav.push('Profile', { username: answer.owner.username })}>{answer.owner.displayName}</T> interpreted “{original.title}” by {original.owner.displayName}</T>
    </View>
  );
}

/** Opens the video on the big screen in Watch. */
export function VideoTile({ v }: { v: VideoCard }) {
  const nav = useNav(), open = () => nav.push('Watch', { v: v.id });
  return (
    <View>
      <Pressable accessibilityRole="link" accessibilityLabel={`Watch ${v.title}`} onPress={open} style={[s.frame, hang, { aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: C.ink }]}>{v.thumbUrl && <Picture uri={v.thumbUrl} style={{ width: '100%', height: '100%' }} />}<View style={s.kind}><Play size={15} color="#fff" /></View></Pressable>
      <T size={17} w={600} numberOfLines={1} onPress={open} style={{ marginTop: 9 }}>{v.title}</T>
      <T color={C.muted} numberOfLines={1}><T color={C.muted} onPress={() => nav.push('Profile', { username: v.owner.username })}>{v.owner.displayName}</T>, {v.discipline.toLowerCase()}</T>
    </View>
  );
}

export const place = (t: Theatre) => [THEATRE_KINDS[t.kind], t.city].filter(Boolean).join(', ');
/** `ring` outlines it, for dark backgrounds. */
export function TheatreTile({ t, ring }: { t: TheatreCard; ring?: boolean }) {
  const nav = useNav();
  return (
    <Pressable accessibilityRole="link" onPress={() => nav.push('Theatre', { id: t.id })} style={[s.card, hang, { backgroundColor: C.ink }, ring && { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }]}>
      {t.covers.length > 0 && <View style={{ flexDirection: 'row', gap: 2, height: 130 }}>{t.covers.map((u, i) => <Picture key={i} uri={u} style={{ flex: 1, height: 130 }} />)}</View>}
      <View style={{ padding: 18 }}><T size={20} w={600} color="#fff">{t.name}</T><T color="rgba(255,255,255,0.75)">{t.partOf ? `Club in ${t.partOf.name}` : place(t)}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>{t.visibility === 'members' && <Lock size={14} color={C.marigold} />}<T color={C.marigold}>{t.role === 'director' ? 'You’re a director' : t.role ? 'You’re a member' : plural(t.memberCount, 'member')}</T></View></View>
    </Pressable>
  );
}
/** A small card that links to a work. */
export const WorkLink = ({ work, over, under }: { work: WorkCard; over?: string; under: string }) => {
  const nav = useNav();
  return (
    <Pressable accessibilityRole="link" onPress={() => nav.push('Work', { id: work.id })} style={s.link}>
      <View style={{ width: 76, height: 76, borderRadius: 4, overflow: 'hidden' }}><Cover work={work} mini /></View>
      <View style={{ flex: 1 }}>{!!over && <T color={C.greenDeep}>{over}</T>}<T w={600} numberOfLines={2}>{work.title}</T><T color={C.greenDeep}>{under}</T></View>
    </Pressable>
  );
};
export const Banner = ({ text, action, onPress, style }: { text: string; action: string; onPress: () => void; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ borderRadius: 16, padding: 22, gap: 14, marginBottom: 40, backgroundColor: C.greenSoft, alignItems: 'flex-start' }, style]}><T size={17}>{text}</T><Button label={action} onPress={onPress} /></View>
);

const s = StyleSheet.create({
  post: { marginHorizontal: -16, marginBottom: 12, backgroundColor: C.surface },
  act: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56, gap: 3 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  frame: { borderRadius: 4, overflow: 'hidden', backgroundColor: C.surface },
  card: { borderRadius: 16, overflow: 'hidden', backgroundColor: C.surface },
  kind: { position: 'absolute', right: 8, bottom: 8, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(32,32,31,0.8)' },
  like: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, minWidth: 44, paddingHorizontal: 8 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, backgroundColor: C.greenSoft, padding: 12 },
});
