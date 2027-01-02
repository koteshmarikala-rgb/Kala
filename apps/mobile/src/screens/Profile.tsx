import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Armchair, Ban, Brush, Ellipsis, Flag, Layers, MessageCircle, Mic, Settings2, Star, Trophy } from 'lucide-react-native';
import { BADGES, STAGE_ROLES, type Badge, type ProfileDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C, tintOf } from '../theme';
import { MyCollections } from './Collections';
import { CollectionList, Crest, FollowButton, Rail, Wall, WorkTile } from '../components/cards';
import { ConnectSheet, ReportSheet } from '../components/dialogs';
import { Scrim } from '../components/light';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Confirm, Empty, IconButton, Load, Menu, Page, Picture, Sheet, Tabs, type Icon } from '../components/ui';

export function Profile({ route: { params: { username } } }: Props<'Profile'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['profile', username, me?.id], queryFn: () => api.profile(username) });
  return <Page><Load q={q}>{(p) => <Detail p={p} />}</Load></Page>;
}
/** The member's own page, behind their picture in the lobby. */
export function Me({ route }: Props<'Me'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['profile', me?.username, me?.id], queryFn: () => api.profile(me!.username), enabled: !!me });
  return <Page><Load q={q}>{(p) => <Detail p={p} asked={route.params?.tab} />}</Load></Page>;
}

const ICONS: Record<Badge, Icon> = { founding: Star, front_row: Armchair, curator: Layers, interpreter: Brush, debut: Mic };
const Count = ({ n, of }: { n: number; of: string }) => <View style={{ flex: 1, alignItems: 'center' }}><T head size={25}>{n.toLocaleString('en-IN')}</T><T size={15} color={C.muted}>{of}</T></View>;
type View3 = 'works' | 'collections' | 'about';
function Detail({ p, asked }: { p: ProfileDetail; asked?: 'works' | 'collections' }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), { data: me } = useSession(), looks = !p.stageRoles.includes('performer'); // Here to look and collect, so collections come first.
  const [open, setOpen] = useState<'connect' | 'report' | 'block' | 'menu' | 'badges' | null>(null), close = () => setOpen(null), [tab, setTab] = useState<View3>(asked ?? (looks || !p.works.length && p.collections.length ? 'collections' : 'works'));
  useEffect(() => { if (asked) setTab(asked); }, [asked]);
  const names = p.mutuals.slice(0, 3).map((m) => m.displayName).join(', '), extra = p.mutuals.length - 3;
  const roles = [...p.stageRoles.map((r) => STAGE_ROLES[r]), ...(p.theatres.some((t) => t.role === 'director') && (!p.isMe || p.showTheatres) ? ['Director'] : [])], heading = (text: string) => <T size={20} w={600} style={{ marginTop: 26, marginBottom: 10 }}>{text}</T>;
  // Their own work is behind their name.
  const cover = [...p.spotlight, ...p.works].find((w) => w.thumbUrl)?.thumbUrl;
  return (
    <>
      <View style={{ alignItems: 'center', gap: 6, marginBottom: 18 }}>
        <View style={{ height: 200, alignSelf: 'stretch', marginHorizontal: -16, marginTop: -20, overflow: 'hidden' }}>{cover ? <Picture uri={cover} style={{ width: '100%', height: 200 }} /> : <View style={{ flex: 1, backgroundColor: tintOf(p.id)[0], opacity: 0.55 }} />}<Scrim from={0.2} /></View>
        <View style={{ marginTop: -92, borderRadius: 66, borderWidth: 5, borderColor: C.canvas }}><Avatar person={p} size={120} /></View>
        <Heading center size={34} style={{ marginTop: 4, lineHeight: 38 }}>{p.displayName}</Heading>
        <T center color={C.muted}>{[p.role === 'organisation' ? 'Art organisation' : '', ...roles, p.city].filter(Boolean).join(', ')}</T>
        {!!p.bio && <T center size={17} style={{ marginTop: 4 }}>{p.bio}</T>}
        {p.mutuals.length > 0 && <T center color={C.main}>You both know {names}{extra > 0 && ` and ${extra} more`}</T>}
        {!p.isMe && !!p.reasons[0] && <T center color={C.main}>{p.reasons[0]}</T>}
        {p.isMe && <View style={{ flexDirection: 'row', alignSelf: 'stretch', marginVertical: 10, borderRadius: 22, backgroundColor: C.surface, paddingVertical: 14 }}><Count n={p.connectionCount} of={p.connectionCount === 1 ? 'connection' : 'connections'} /><Count n={p.followerCount} of={p.followerCount === 1 ? 'follower' : 'followers'} /><Count n={p.followingCount} of="following" /></View>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch', marginTop: p.isMe ? 0 : 12 }}>{p.isMe ? <Button look="quiet" icon={Settings2} label="Edit profile and settings" onPress={() => nav.navigate('Settings')} style={{ flex: 1 }} /> : <>
          <FollowButton person={p} source="profile" look="primary" wide />
          {p.connection === 'none' && <Button look="quiet" label="Connect" onPress={() => gate(() => setOpen('connect'))} style={{ flex: 1 }} />}
          {p.connection === 'incoming' && <Button look="soft" label="Answer request" onPress={() => nav.navigate('Connections')} style={{ flex: 1 }} />}
          {p.connection === 'outgoing' && <T center color={C.muted} style={{ flex: 1 }}>Request sent</T>}
          {p.connection === 'connected' && <Button look="quiet" icon={MessageCircle} label="Message" onPress={() => nav.push('Conversation', { username: p.username })} style={{ flex: 1 }} />}
          <IconButton label={`More about ${p.displayName}`} icon={Ellipsis} onPress={() => setOpen('menu')} />
        </>}</View>
        {p.isMe && <T center size={14} color={C.muted}>Only you see the three numbers.</T>}
      </View>
      <Tabs tabs={[['works', 'Works'], ['collections', 'Collections'], ['about', 'About']]} now={tab} onChange={setTab} />
      {tab === 'works' && <>
        {p.spotlight.length > 0 && <View style={{ marginBottom: 28 }}><Heading size={23} style={{ marginBottom: 12 }}>Spotlight</Heading><Rail width={270}>{p.spotlight.map((w) => <WorkTile key={w.id} work={w} height={270} among={[...p.spotlight, ...p.works.filter((x) => !p.spotlight.some((y) => y.id === x.id))]} />)}</Rail></View>}
        {p.works.length ? <Wall works={p.works} /> : <Empty title={p.isMe ? 'Share your first work' : 'Nothing shared yet'} action={p.isMe ? <Button label="Share something" onPress={() => nav.navigate('Share')} /> : undefined}>{p.isMe ? 'A picture, a song, a film or a few words.' : looks ? 'Here to watch, and that counts.' : undefined}</Empty>}
      </>}
      {tab === 'collections' && (p.isMe ? <MyCollections /> : p.collections.length ? <CollectionList cs={p.collections} owner={false} /> : <Empty title="No collections yet" />)}
      {tab === 'about' && <View style={{ marginTop: -26 }}>
        {(p.badges.length > 0 || p.wins.length > 0 || p.isMe) && <>{heading('Badges')}
          {p.wins.map((w) => <Pressable key={w.work.id} accessibilityRole="link" onPress={() => nav.push('Work', { id: w.work.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 }}><View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft }}><Trophy size={22} color={C.main} /></View><View style={{ flex: 1 }}><T w={600}>{w.votes !== null ? 'Audience’s choice' : 'Picked'}</T><T color={C.muted}>{w.challenge.title}</T></View></Pressable>)}
          {(Object.keys(BADGES) as Badge[]).filter((b) => p.badges.includes(b)).map((b) => <BadgeRow key={b} b={b} />)}
          {!p.badges.length && !p.wins.length && <T color={C.muted}>Your first one is close. Watching counts as much as making.</T>}
          {p.isMe && <Go onPress={() => setOpen('badges')} style={{ paddingVertical: 10 }}>How badges are earned</Go>}</>}
        {p.theatres.length > 0 && <>{heading('Theatres and clubs')}
          {p.theatres.map((t) => <Pressable key={t.id} accessibilityRole="link" onPress={() => nav.push('Theatre', { id: t.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 }}><Crest t={{ ...t, covers: [] }} size={46} /><View style={{ flex: 1 }}><T w={600}>{t.name}</T>{t.role === 'director' && <T color={C.muted}>Director</T>}</View></Pressable>)}
          {p.isMe && <><T color={C.muted}>{p.showTheatres ? 'Shown on your profile.' : 'Only you see this list.'}</T><Go style={{ paddingVertical: 10 }} onPress={() => act(() => api.updateProfile({ showTheatres: !p.showTheatres }), p.showTheatres ? 'Hidden from your profile.' : 'Shown on your profile.')}>{p.showTheatres ? 'Hide it' : 'Show it to others'}</Go></>}</>}
        {p.disciplines.length + p.interests.length > 0 && <>{heading('Loves')}<T>{[...p.disciplines, ...p.interests].slice(0, 9).join(', ')}</T></>}
        {heading('Username')}<T>@{p.username}</T>
        {/^https?:\/\//.test(p.link) && <>{heading('Link')}<Go numberOfLines={1} onPress={() => { Linking.openURL(p.link).catch(() => {}); }}>{p.link.replace(/^https?:\/\//, '')}</Go></>}
      </View>}
      {open === 'badges' && <Sheet title="How badges are earned" onClose={close}><View><View style={{ flexDirection: 'row', gap: 14, paddingVertical: 8 }}><Trophy size={24} color={C.main} /><View style={{ flex: 1 }}><T w={600}>Challenge winner</T><T color={C.muted}>Picked by the people running a challenge, or voted for by its audience</T></View></View>{(Object.keys(BADGES) as Badge[]).map((b) => <BadgeRow key={b} b={b} earned={p.badges.includes(b)} />)}</View></Sheet>}
      {open === 'menu' && <Menu title={p.displayName} onClose={close} items={[
        ...(me?.isAdmin ? [{ label: p.isFounding ? 'Remove founding member' : 'Make founding member', icon: Star, onPress: () => act(() => api.setFounding(p.id, !p.isFounding), p.isFounding ? 'No longer a founding member.' : 'Now a founding member.') }] : []),
        { label: 'Report', icon: Flag, onPress: () => gate(() => setOpen('report')) }, { label: 'Block', icon: Ban, danger: true, onPress: () => gate(() => setOpen('block')) },
      ]} />}
      {open === 'connect' && <ConnectSheet person={p} source="profile" onClose={close} />}
      {open === 'report' && <ReportSheet type="profile" id={p.id} what={p.displayName} onClose={close} />}
      {open === 'block' && <Confirm title={`Block ${p.displayName}?`} action="Block" onClose={close} onYes={() => { close(); track('block_user', {}); act(async () => { await api.setBlocked(p.id, true); nav.popTo('Start'); }, `${p.displayName} is blocked.`); }}>You won’t see each other’s work, comments or requests, and any connection ends. They aren’t told. You can undo this in Settings.</Confirm>}
    </>
  );
}

const BadgeRow = ({ b, earned = true }: { b: Badge; earned?: boolean }) => { const I = ICONS[b]; return (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 }}><View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: earned ? C.main : C.line }}><I size={22} color={earned ? C.night : C.muted} /></View><View style={{ flex: 1 }}><T w={600}>{BADGES[b][0]}</T><T color={C.muted}>{BADGES[b][1]}</T></View></View>); };
