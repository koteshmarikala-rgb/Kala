import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Ban, Ellipsis, Flag, MessageCircle, Settings2, Star } from 'lucide-react-native';
import { ROLES, type ProfileDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props, type Tabs as TabScreens } from '../lib/nav';
import { C } from '../theme';
import { MyCollections } from './Collections';
import { CollectionList, FollowButton, Wall } from '../components/cards';
import { ConnectSheet, ReportSheet } from '../components/dialogs';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Confirm, Empty, Founding, IconButton, Load, Menu, Page, Tabs } from '../components/ui';

export function Profile({ route: { params: { username } } }: Props<'Profile'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['profile', username, me?.id], queryFn: () => api.profile(username) });
  return <Page><Load q={q}>{(p) => <Detail p={p} />}</Load></Page>;
}
/** The last tab: the member's own page. */
export function Me({ route }: BottomTabScreenProps<TabScreens, 'Me'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['profile', me?.username, me?.id], queryFn: () => api.profile(me!.username), enabled: !!me });
  return <Page><Load q={q}>{(p) => <Detail p={p} asked={route.params?.tab} />}</Load></Page>;
}

const Count = ({ n, of }: { n: number; of: string }) => <View style={{ flex: 1, alignItems: 'center' }}><T size={20} w={600}>{n.toLocaleString('en-IN')}</T><T size={15} color={C.muted}>{of}</T></View>;
function Detail({ p, asked }: { p: ProfileDetail; asked?: 'works' | 'collections' }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), { data: me } = useSession(), looks = p.role === 'enthusiast'; // Here to look and collect, so collections come first.
  const [open, setOpen] = useState<'connect' | 'report' | 'block' | 'menu' | null>(null), close = () => setOpen(null), [tab, setTab] = useState(asked ?? (looks || !p.works.length && p.collections.length ? 'collections' : 'works'));
  useEffect(() => { if (asked) setTab(asked); }, [asked]);
  const names = p.mutuals.slice(0, 3).map((m) => m.displayName).join(', '), extra = p.mutuals.length - 3;
  return (
    <>
      <View style={{ alignItems: 'center', gap: 6, marginBottom: 18 }}>
        <Avatar person={p} size={108} />
        <Heading center size={28} style={{ marginTop: 6 }}>{p.displayName}</Heading>
        <T center color={C.muted}>@{p.username}, {[ROLES[p.role], p.city].filter(Boolean).join(', ')}</T>{p.isFounding && <View><Founding /></View>}
        {!!p.bio && <T center size={17} style={{ marginTop: 4 }}>{p.bio}</T>}
        {/^https?:\/\//.test(p.link) && <Go numberOfLines={1} onPress={() => { Linking.openURL(p.link).catch(() => {}); }}>{p.link.replace(/^https?:\/\//, '')}</Go>}
        {p.theatres.length > 0 && <T center>Member of {p.theatres.map((t, i) => <T key={t.id}>{i > 0 && ', '}<Go onPress={() => nav.push('Theatre', { id: t.id })}>{t.name}</Go></T>)}</T>}
        {p.mutuals.length > 0 && <T center color={C.green}>You both know {names}{extra > 0 && ` and ${extra} more`}</T>}
        {!p.isMe && !!p.reasons[0] && <T center color={C.green}>{p.reasons[0]}</T>}
        <View style={{ flexDirection: 'row', alignSelf: 'stretch', marginVertical: 10 }}><Count n={p.connectionCount} of={p.connectionCount === 1 ? 'connection' : 'connections'} /><Count n={p.followerCount} of={p.followerCount === 1 ? 'follower' : 'followers'} /><Count n={p.followingCount} of="following" /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch' }}>{p.isMe ? <Button look="quiet" icon={Settings2} label="Edit profile and settings" onPress={() => nav.navigate('Settings')} style={{ flex: 1 }} /> : <>
          <FollowButton person={p} source="profile" look="primary" wide />
          {p.connection === 'none' && <Button look="quiet" label="Connect" onPress={() => gate(() => setOpen('connect'))} style={{ flex: 1 }} />}
          {p.connection === 'incoming' && <Button look="soft" label="Answer request" onPress={() => nav.navigate('Connections')} style={{ flex: 1 }} />}
          {p.connection === 'outgoing' && <T center color={C.muted} style={{ flex: 1 }}>Request sent</T>}
          {p.connection === 'connected' && <Button look="quiet" icon={MessageCircle} label="Message" onPress={() => nav.push('Conversation', { username: p.username })} style={{ flex: 1 }} />}
          <IconButton label={`More about ${p.displayName}`} icon={Ellipsis} onPress={() => setOpen('menu')} />
        </>}</View>
      </View>
      <Tabs tabs={[['works', 'Works'], ['collections', 'Collections']]} now={tab} onChange={setTab} />
      {tab === 'works' ? p.works.length ? <Wall works={p.works} /> : <Empty title={p.isMe ? 'Share your first work' : 'Nothing shared yet'} action={p.isMe ? <Button label="Share something" onPress={() => nav.navigate('Start', { screen: 'Create' })} /> : undefined}>{p.isMe ? 'A picture, a song, a film or a few words.' : undefined}</Empty>
        : p.isMe ? <MyCollections /> : p.collections.length ? <CollectionList cs={p.collections} owner={false} /> : <Empty title="No collections yet" />}
      {open === 'menu' && <Menu title={p.displayName} onClose={close} items={[
        ...(me?.isAdmin ? [{ label: p.isFounding ? 'Remove founding creator' : 'Make founding creator', icon: Star, onPress: () => act(() => api.setFounding(p.id, !p.isFounding), p.isFounding ? 'No longer a founding creator.' : 'Now a founding creator.') }] : []),
        { label: 'Report', icon: Flag, onPress: () => gate(() => setOpen('report')) }, { label: 'Block', icon: Ban, danger: true, onPress: () => gate(() => setOpen('block')) },
      ]} />}
      {open === 'connect' && <ConnectSheet person={p} source="profile" onClose={close} />}
      {open === 'report' && <ReportSheet type="profile" id={p.id} what={p.displayName} onClose={close} />}
      {open === 'block' && <Confirm title={`Block ${p.displayName}?`} action="Block" onClose={close} onYes={() => { close(); track('block_user', {}); act(async () => { await api.setBlocked(p.id, true); nav.popTo('Start'); }, `${p.displayName} is blocked.`); }}>You won’t see each other’s work, comments or requests, and any connection ends. They aren’t told. You can undo this in Settings.</Confirm>}
    </>
  );
}
