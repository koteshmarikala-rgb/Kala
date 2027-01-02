import { useEffect, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Heart, MessageCircle, Send } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { VideoCard } from '@kala/types';
import { track } from '@kala/analytics';
import { credit } from '@kala/business-logic';
import { api, plural, useAct, useGate, useScreenQuery, useSession, useShare } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { FullVideo } from '../components/players';
import { T } from '../components/text';
import { Avatar, Button, IconButton, Load, Picture, type Icon } from '../components/ui';

/** Videos one at a time, filling the screen. Swipe up for the next. */
export function Watch({ navigation, route: { params } }: Props<'Watch'>) {
  const { data: me } = useSession(), gate = useGate(), nav = useNav(), inset = useSafeAreaInsets(), focused = useIsFocused();
  const q = useScreenQuery({ queryKey: ['videos', me?.id], queryFn: () => api.videos() });
  return (
    <View style={{ flex: 1, backgroundColor: '#0f0f10' }}>
      {focused && <StatusBar style="light" />}
      <Load q={q}>{(vs) => vs.length ? <Reel videos={apart(vs, me?.id, params?.v)} first={params?.v} /> : (
        <View style={{ flex: 1, justifyContent: 'center', padding: 32, gap: 16, alignItems: 'center' }}><T center size={21} w={600} color="#fff">The screen is free</T><T center color="rgba(255,255,255,0.75)">Nobody has shared a video yet. Yours can be the first, up to 60 seconds long.</T><Button look="primary" label="Share a video" onPress={() => gate(() => nav.push('Share'))} /></View>)}</Load>
      <View style={{ position: 'absolute', left: 4, top: inset.top + 6 }}><IconButton label="Go back" icon={ArrowLeft} color="#fff" onPress={() => (navigation.canGoBack() ? navigation.goBack() : nav.popTo('Start'))} /></View>
    </View>
  );
}

/** Your own videos and other people's never follow each other: yours play when one of them was opened, and theirs otherwise. */
function apart(all: VideoCard[], me?: string, first?: string) {
  const mine = all.filter((v) => v.ownerId === me), others = all.filter((v) => v.ownerId !== me);
  return mine.some((v) => v.id === first) || !others.length ? mine : others;
}
function Reel({ videos, first }: { videos: VideoCard[]; first?: string }) {
  // The order stays as it was when the screen opened, with the chosen one first.
  const [order] = useState(() => { const ids = videos.map((v) => v.id); return first && ids.includes(first) ? [first, ...ids.filter((x) => x !== first)] : ids; });
  const [tall, setTall] = useState(0), [now, setNow] = useState(0), list = order.flatMap((id) => videos.find((v) => v.id === id) ?? []);
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setTall(e.nativeEvent.layout.height)}>
      {tall > 0 && <FlatList data={list} keyExtractor={(v) => v.id} pagingEnabled showsVerticalScrollIndicator={false} getItemLayout={(_, i) => ({ length: tall, offset: tall * i, index: i })} windowSize={3} initialNumToRender={1}
        scrollEventThrottle={64} onScroll={(e) => setNow(Math.max(0, Math.min(list.length - 1, Math.round(e.nativeEvent.contentOffset.y / tall))))} extraData={now}
        renderItem={({ item, index }) => <View style={{ height: tall }}><Showing v={item} on={index === now} /></View>} />}
    </View>
  );
}

const Side = ({ icon: I, label, said, on, onPress }: { icon: Icon; label: string; said: string; on?: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={said} accessibilityState={{ selected: !!on }} onPress={onPress} style={{ alignItems: 'center', minWidth: 60, paddingVertical: 8, gap: 3 }}><I size={31} color={on ? '#ff6b52' : '#fff'} fill={on ? '#ff6b52' : 'none'} /><T size={13} w={600} color="#fff" style={s.words} maxFontSizeMultiplier={1.15}>{label}</T></Pressable>
);
function Showing({ v, on }: { v: VideoCard; on: boolean }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), share = useShare(), inset = useSafeAreaInsets(), told = useRef(false);
  useEffect(() => { if (on && !told.current) { told.current = true; track('video_play', { discipline: v.discipline }); } }, [on, v.discipline]);
  return (
    <View style={{ flex: 1 }}>
      {v.thumbUrl && <Picture uri={v.thumbUrl} fit="contain" style={StyleSheet.absoluteFill} />}
      {on && <FullVideo uri={v.mediaUrl} title={v.title} />}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 8, bottom: inset.bottom + (Platform.OS === 'web' ? 24 : 16), flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        <View style={{ flex: 1, gap: 8, paddingBottom: 8 }}>
          <Pressable accessibilityRole="link" accessibilityLabel={v.owner.displayName} onPress={() => nav.push('Profile', { username: v.owner.username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Avatar person={v.owner} size={44} /><T size={15} w={600} color="#fff" style={[s.words, { flexShrink: 1 }]}>{credit(v)}</T></Pressable>
          <T size={18} w={600} color="#fff" style={s.words} onPress={() => nav.push('Work', { id: v.id })}>{v.title}</T>
          {!!v.description && <T color="#fff" numberOfLines={2} style={s.words}>{v.description}</T>}
        </View>
        <View>
          <Side icon={Heart} on={v.liked} label={v.likeCount ? String(v.likeCount) : 'Like'} said={`${v.liked ? 'Unlike' : 'Like'} ${v.title}, ${plural(v.likeCount, 'like')}`} onPress={() => gate(() => { if (!v.liked) track('like', {}); act(() => api.setLiked(v.id, !v.liked)); })} />
          <Side icon={MessageCircle} label="Comment" said={`Comment on ${v.title}`} onPress={() => nav.push('Work', { id: v.id, comment: true })} />
          <Side icon={Send} label="Share" said={`Share ${v.title}`} onPress={() => share('work', `/w/${v.id}`, v.title)} />
        </View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({ words: { textShadowColor: 'rgba(0,0,0,0.65)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } } });
