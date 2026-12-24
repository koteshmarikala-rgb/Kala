import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { ConnectionView, NotificationView } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, plural, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { Go, T } from '../components/text';
import { Avatar, Button, Empty, Load, Page, Picture, Row, Section, Title } from '../components/ui';

function Person({ c, note = true, children }: { c: ConnectionView; note?: boolean; children: ReactNode }) {
  const nav = useNav();
  return (
    <View style={{ borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, padding: 18, gap: 14 }}>
      <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: c.person.username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar person={c.person} size={48} /><View style={{ flex: 1 }}><T w={600}>{c.person.displayName}</T><T color={C.muted}>{c.reason}, {ago(c.createdAt)}</T></View></Pressable>
      {note && !!c.note && <T size={17}>{c.note}</T>}<Row>{children}</Row>
    </View>
  );
}
const List = ({ children }: { children: ReactNode }) => <View style={{ gap: 12 }}>{children}</View>;

export function Connections() {
  const { data: me } = useSession(), { act } = useAct(), nav = useNav();
  const q = useScreenQuery({ queryKey: ['connections', me?.id], queryFn: () => api.connections() });
  const answer = (c: ConnectionView, yes: boolean) => { if (yes) track('connection_request_accepted', {}); act(() => api.respondConnection(c.id, yes), yes ? `You’re connected with ${c.person.displayName}.` : 'Declined. They aren’t told.'); };
  return (
    <Page>
      <Title>Connections</Title>
      <Load q={q}>{(d) => <>
        <Section title="Requests for you" show={d.incoming.length}><List>{d.incoming.map((c) => <Person key={c.id} c={c}><Button label="Accept" onPress={() => answer(c, true)} /><Button look="quiet" label="Decline" onPress={() => answer(c, false)} /></Person>)}</List></Section>
        <Section title="Waiting for an answer" show={d.outgoing.length}><List>{d.outgoing.map((c) => <Person key={c.id} c={c}><Button look="quiet" label="Withdraw" onPress={() => act(() => api.removeConnection(c.id), 'Request withdrawn.')} /></Person>)}</List></Section>
        <Section title={plural(d.connected.length, 'connection')} show={d.connected.length}><List>{d.connected.map((c) => <Person key={c.id} c={c} note={false}><Button look="soft" label="Message" onPress={() => nav.push('Conversation', { username: c.person.username })} /><Button look="bare" label="End connection" onPress={() => act(() => api.removeConnection(c.id), 'Connection ended.')} /></Person>)}</List></Section>
        {!d.incoming.length && !d.outgoing.length && !d.connected.length && <Empty title="No connections yet" action={<Button label="Discover people" onPress={() => nav.navigate('Start', { screen: 'Discover', params: { tab: 'artists' } })} />}>Connect with people you meet on Discover.</Empty>}
      </>}</Load>
    </Page>
  );
}

export function sentence(n: NotificationView): { text: ReactNode; go: (nav: ReturnType<typeof useNav>) => void } {
  const who = [...new Set(n.actors.map((a) => a.displayName))], names = who.length <= 2 ? who.join(' and ') : `${who[0]} and ${who.length - 1} others`;
  const work = (nav: ReturnType<typeof useNav>) => { if (n.work) nav.push('Work', { id: n.work.id }); }, person = (nav: ReturnType<typeof useNav>) => { if (n.actors[0]) nav.push('Profile', { username: n.actors[0].username }); };
  const b = <T w={700}>{names}</T>, t = `“${n.work?.title}”`;
  switch (n.kind) {
    case 'follow': return { text: <>{b} followed you</>, go: person };
    case 'like': return { text: <>{b} liked {t}</>, go: work };
    case 'collect': return { text: <>{b} added {t} to a collection</>, go: work };
    case 'comment': return { text: <>{b} commented on {t}: {n.text}</>, go: work };
    case 'interpretation': return { text: <>{b} interpreted “{n.text}” with {t}</>, go: work };
    case 'picked': return { text: <><T w={700}>{n.text}</T> picked {t}</>, go: work };
    case 'connection_request': return { text: <>{b} would like to connect: {n.text}</>, go: (nav) => nav.navigate('Connections') };
    case 'connection_accepted': return { text: <>You’re now connected with {b}</>, go: person };
    case 'content_hidden': return { text: n.text, go: work };
    case 'report_outcome': return { text: n.text, go: (nav) => nav.navigate('Legal', { page: 'guidelines' }) };
  }
}
export function Notifications() {
  const { data: me } = useSession(), client = useQueryClient(), marked = useRef(false), nav = useNav();
  const q = useScreenQuery({ queryKey: ['notifications', me?.id], queryFn: () => api.notifications(), staleTime: 0 });
  // Clears the badge once the list has been seen, and keeps the "new" tint until the next visit.
  useEffect(() => { if (q.data && !marked.current) { marked.current = true; api.markNotificationsRead().then(() => client.invalidateQueries({ queryKey: ['badges'] }), () => {}); } }, [q.data, client]);
  return (
    <Page>
      <Title>Notifications</Title>
      <Load q={q}>{(ns) => ns.length ? <View style={{ gap: 8 }}>{ns.map((n) => { const s = sentence(n); return (
        <Pressable key={n.id} accessibilityRole="link" onPress={() => { track('notification_open', { type: n.kind }); s.go(nav); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, padding: 14, backgroundColor: n.read ? 'transparent' : C.greenSoft }}>
          {n.actors[0] && <Avatar person={n.actors[0]} size={44} />}<View style={{ flex: 1 }}><T numberOfLines={3}>{s.text}</T><T size={15} color={C.muted}>{ago(n.createdAt)}</T></View>
          {n.work?.thumbUrl && <Picture uri={n.work.thumbUrl} style={{ width: 54, height: 54, borderRadius: 4 }} />}
        </Pressable>); })}</View> : <Empty title="Nothing new">When someone responds to you or your work, you’ll see it here.</Empty>}</Load>
      <T center style={{ marginTop: 24 }}><Go onPress={() => nav.navigate('Settings')}>Choose what you’re told about</Go></T>
    </Page>
  );
}
