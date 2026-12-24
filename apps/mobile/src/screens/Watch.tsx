import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Film, Lock, Play, Plus } from 'lucide-react-native';
import type { VideoCard } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { LikeButton } from '../components/cards';
import { Video } from '../components/players';
import { Heading, T } from '../components/text';
import { Avatar, Button, Chip, Chips, Empty, Load, Page, Picture, Row, Title } from '../components/ui';

/** The videos people have shared, with one on the big screen. */
export function Watch({ route: { params } }: Props<'Watch'>) {
  const { data: me } = useSession(), gate = useGate(), nav = useNav(), q = useScreenQuery({ queryKey: ['videos', me?.id], queryFn: () => api.videos() });
  return (
    <Page>
      <Load q={q}>{(vs) => vs.length ? <Stage videos={vs} first={params?.v} /> : <><Title sub="Performances, films and lessons, shared by people here.">Watch</Title><Empty title="The screen is free">Nobody has shared a video yet. Yours can be the first, up to 60 seconds long.</Empty></>}</Load>
      <Row style={{ marginTop: 24, justifyContent: 'center' }}><Button look="quiet" icon={Plus} label="Share a video" onPress={() => gate(() => nav.push('Share'))} /></Row>
    </Page>
  );
}
function Stage({ videos, first }: { videos: VideoCard[]; first?: string }) {
  const nav = useNav(), [id, setId] = useState(first), [form, setForm] = useState(''), [chose, setChose] = useState(false);
  const now = videos.find((v) => v.id === id) ?? videos[0]!, forms = [...new Set(videos.map((v) => v.discipline))], list = videos.filter((v) => !form || v.discipline === form), owner = () => nav.push('Profile', { username: now.owner.username });
  return (
    <>
      {/* Starts by itself only when someone picked it. */}
      <Video key={now.id} uri={now.mediaUrl} poster={now.thumbUrl} width={now.width} height={now.height} title={now.title} autoPlay={chose} onPlay={() => track('video_play', { discipline: now.discipline })} />
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
        <Pressable accessibilityRole="link" accessibilityLabel={now.owner.displayName} onPress={owner}><Avatar person={now.owner} size={46} /></Pressable>
        <View style={{ flex: 1 }}><Heading size={22}>{now.title}</Heading><T color={C.muted}><T onPress={owner}>{now.owner.displayName}</T>, {ago(now.createdAt)}{now.theatre && <>, at <T onPress={() => nav.push('Theatre', { id: now.theatre!.id })}>{now.theatre.name}</T></>}</T></View>
        <LikeButton work={now} />
      </View>
      {now.membersOnly && <Row style={{ marginTop: 10, gap: 6 }}><Lock size={15} color={C.muted} /><T color={C.muted}>Only members of its theatre can see this.</T></Row>}
      {!!now.description && <T size={17} style={{ marginTop: 10 }}>{now.description}</T>}
      <Row style={{ marginTop: 14, marginBottom: 24 }}><Button look="soft" label="Comments and more" onPress={() => nav.push('Work', { id: now.id })} /></Row>
      {forms.length > 1 && <View style={{ marginBottom: 12 }}><Chips><Chip label="All" on={!form} onPress={() => setForm('')} />{forms.map((f) => <Chip key={f} label={f} on={form === f} onPress={() => setForm(form === f ? '' : f)} />)}</Chips></View>}
      {list.map((v) => (
        <Pressable key={v.id} accessibilityRole="button" accessibilityLabel={`Play ${v.title} by ${v.owner.displayName}`} accessibilityState={{ selected: v.id === now.id }} onPress={() => { setChose(true); setId(v.id); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 12, padding: 8, marginHorizontal: -8, backgroundColor: v.id === now.id ? C.greenSoft : 'transparent' }}>
          <View style={{ width: 140, aspectRatio: 16 / 9, borderRadius: 8, overflow: 'hidden', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>{v.thumbUrl ? <Picture uri={v.thumbUrl} style={{ width: '100%', height: '100%' }} /> : <Film size={24} color="rgba(255,255,255,0.6)" />}<View style={{ position: 'absolute', right: 6, bottom: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(32,32,31,0.8)', alignItems: 'center', justifyContent: 'center' }}><Play size={13} color="#fff" /></View></View>
          <View style={{ flex: 1 }}><T w={600} numberOfLines={2}>{v.title}</T><T color={C.muted} numberOfLines={1}>{v.owner.displayName}</T></View>
        </Pressable>))}
    </>
  );
}
