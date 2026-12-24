import { useState } from 'react';
import { Linking, View } from 'react-native';
import { MessageCircle, Settings2 } from 'lucide-react-native';
import { ROLES, type ProfileDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { CollectionList, FollowButton, Wall } from '../components/cards';
import { ConnectSheet, ReportSheet } from '../components/dialogs';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Confirm, Empty, Founding, Load, Page, Row, Section } from '../components/ui';

export function Profile({ route: { params: { username } } }: Props<'Profile'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['profile', username, me?.id], queryFn: () => api.profile(username) });
  return <Page><Load q={q}>{(p) => <Detail p={p} />}</Load></Page>;
}
function Detail({ p }: { p: ProfileDetail }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), { data: me } = useSession(), looks = p.role === 'enthusiast'; // Here to look and collect, so sharing isn't the first thing to suggest.
  const [open, setOpen] = useState<'connect' | 'report' | 'block' | null>(null), close = () => setOpen(null);
  const names = p.mutuals.slice(0, 3).map((m) => m.displayName).join(', '), extra = p.mutuals.length - 3;
  const browse = () => nav.navigate('Start', { screen: 'Discover', params: { tab: 'works' } });
  return (
    <>
      <View style={{ marginBottom: 36, gap: 10 }}>
        <Avatar person={p} size={104} />
        <Heading size={34}>{p.displayName}</Heading>
        <T color={C.muted}>@{p.username}   {[ROLES[p.role], p.city].filter(Boolean).join(', ')}</T>{p.isFounding && <Founding />}
        {!!p.bio && <T size={17}>{p.bio}</T>}
        {/^https?:\/\//.test(p.link) && <Go numberOfLines={1} onPress={() => { Linking.openURL(p.link).catch(() => {}); }}>{p.link.replace(/^https?:\/\//, '')}</Go>}
        <T color={C.muted}>{[...p.disciplines, ...p.interests].join(', ')}</T>
        <Row style={{ columnGap: 18, rowGap: 0 }}><T>{plural(p.connectionCount, 'connection')}</T><T>{plural(p.followerCount, 'follower')}</T><T>{p.followingCount} following</T></Row>
        {p.theatres.length > 0 && <T>Member of {p.theatres.map((t, i) => <T key={t.id}>{i > 0 && ', '}<Go onPress={() => nav.push('Theatre', { id: t.id })}>{t.name}</Go></T>)}</T>}
        {p.mutuals.length > 0 && <T color={C.green}>You both know {names}{extra > 0 && ` and ${extra} more`}</T>}
        {!p.isMe && !!p.reasons[0] && <T color={C.green}>{p.reasons.slice(0, 2).join('. ')}</T>}
        <Row style={{ marginTop: 6 }}>{p.isMe ? <>
          {looks ? <Button label="Your collections" onPress={() => nav.navigate('Start', { screen: 'Collections' })} /> : <Button label="Share a work" onPress={() => nav.navigate('Start', { screen: 'Create' })} />}
          <Button look="quiet" icon={Settings2} label="Settings" onPress={() => nav.navigate('Settings')} />
        </> : <>
          <FollowButton person={p} source="profile" look="primary" />
          {p.connection === 'none' && <Button look="quiet" label="Connect" onPress={() => gate(() => setOpen('connect'))} />}
          {p.connection === 'incoming' && <Button look="soft" label="Answer their request" onPress={() => nav.navigate('Connections')} />}
          {p.connection === 'outgoing' && <T color={C.muted} style={{ paddingHorizontal: 12 }}>Request sent</T>}
          {p.connection === 'connected' && <Button look="quiet" icon={MessageCircle} label="Message" onPress={() => nav.push('Conversation', { username: p.username })} />}
          <Button look="bare" label="Report" onPress={() => gate(() => setOpen('report'))} /><Button look="bare" label="Block" onPress={() => gate(() => setOpen('block'))} />
          {me?.isAdmin && <Button look="soft" label={p.isFounding ? 'Remove founding creator' : 'Make founding creator'} onPress={() => act(() => api.setFounding(p.id, !p.isFounding), p.isFounding ? 'No longer a founding creator.' : 'Now a founding creator.')} />}
        </>}</Row>
      </View>
      {!p.works.length && !p.collections.length && (!p.isMe ? <Empty title="Nothing shared yet" /> : looks ? <Empty title="Start your first collection" action={<Button label="Browse artworks" onPress={browse} />}>Gather the works you love and put them in order. It’s how people here get to know your taste.</Empty> : <Empty title="Share your first work">New members’ first works get their own place on everyone’s Home.</Empty>)}
      <Section title="Works" show={p.works.length}><Wall works={p.works} /></Section>
      <Section title="Collections" show={p.collections.length}><CollectionList cs={p.collections} owner={false} /></Section>
      {open === 'connect' && <ConnectSheet person={p} source="profile" onClose={close} />}
      {open === 'report' && <ReportSheet type="profile" id={p.id} what={p.displayName} onClose={close} />}
      {open === 'block' && <Confirm title={`Block ${p.displayName}?`} action="Block" onClose={close} onYes={() => { close(); track('block_user', {}); act(async () => { await api.setBlocked(p.id, true); nav.popTo('Start'); }, `${p.displayName} is blocked.`); }}>You won’t see each other’s work, comments or requests, and any connection ends. They aren’t told. You can undo this in Settings.</Confirm>}
    </>
  );
}
