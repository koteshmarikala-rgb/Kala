import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { Feeling, Happening, ConnectionView, NotificationView } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, plural, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { Cover } from '../components/cards';
import { ArtsNews, Happened, PostUpdate, Updates } from '../components/news';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Empty, Load, Page, Row, Section, Tabs, Tip, Title } from '../components/ui';

function Person({ c, note = true, children }: { c: ConnectionView; note?: boolean; children: ReactNode }) {
  const nav = useNav();
  return (
    <View style={{ borderRadius: 24, backgroundColor: C.surface, padding: 18, gap: 14 }}>
      <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: c.person.username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar person={c.person} size={48} /><View style={{ flex: 1 }}><T w={600}>{c.person.displayName}</T><T color={C.muted}>{c.reason}, {ago(c.createdAt)}</T></View></Pressable>
      {note && !!c.note && <T size={15}>{c.note}</T>}<Row>{children}</Row>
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
        {!d.incoming.length && !d.outgoing.length && !d.connected.length && <Empty title="No connections yet" action={<Button label="Discover people" onPress={() => nav.navigate('Discover', { tab: 'artists' })} />} />}
      </>}</Load>
    </Page>
  );
}

const THING = { image: 'picture', video: 'video', audio: 'song', text: 'writing' } as const;
/** `me` tells a response to your own work from an answer to what you said. */
export function sentence(n: NotificationView, me?: string): { text: ReactNode; go: (nav: ReturnType<typeof useNav>) => void } {
  const who = [...new Set(n.actors.map((a) => a.displayName))], names = who.length <= 2 ? who.join(' and ') : `${who[0]} and ${who.length - 1} others`;
  const work = (nav: ReturnType<typeof useNav>) => { if (n.work) nav.push('Work', { id: n.work.id }); }, person = (nav: ReturnType<typeof useNav>) => { if (n.actors[0]) nav.push('Profile', { username: n.actors[0].username }); };
  const b = <T w={700}>{names}</T>, t = n.work ? THING[n.work.mediaKind] : 'work'; // The picture beside it shows which.
  switch (n.kind) {
    case 'follow': return { text: <>{b} followed you</>, go: person };
    case 'like': { const f = n.text as Feeling, your = `Your ${t}`; return { text: who.length > 1 ? <>{b} felt something in your {t}</> : f === 'moved' ? <>{your} moved {b}</> : f === 'smile' ? <>{your} made {b} smile</> : f === 'calm' ? <>{your} calmed {b}</> : f === 'think' ? <>{your} made {b} think</> : f === 'create' ? <>{your} makes {b} want to create</> : <>{b} liked your {t}</>, go: work }; }
    case 'collect': return { text: <>{b} collected your {t}</>, go: work };
    case 'comment': return { text: n.work?.ownerId === me ? <>{b} on your {t}: “{n.text}”</> : <>{b} answered you: “{n.text}”</>, go: work };
    case 'interpretation': return { text: <>{b} made something from “{n.text}”</>, go: work };
    case 'picked': return { text: <><T w={700}>{n.text}</T> picked your {t}</>, go: work };
    case 'connection_request': return { text: <>{b} would like to connect</>, go: (nav) => nav.navigate('Connections') };
    case 'connection_accepted': return { text: <>You’re now connected with {b}</>, go: person };
    case 'maker_request': return { text: <>{b} asked you to put your name on a {t}</>, go: work };
    case 'maker_accepted': return { text: <>{b} put their name on your {t} with you</>, go: work };
    case 'showcase': return { text: <>{b} put your {t} in a showcase: <T w={700}>{n.text}</T></>, go: work };
    case 'content_hidden': return { text: n.text, go: (nav) => nav.navigate('Decisions') };
    case 'report_outcome': return { text: n.text, go: (nav) => nav.navigate('Legal', { page: 'guidelines' }) };
  }
}
const VIEWS = [['you', 'For you'], ['around', 'Others'], ['news', 'News']] as const;
/** Everything that happened: to you, in your theatres and city, and what KALA and your theatres announced. */
export function Notifications({ route }: Partial<Props<'Notifications'>>) {
  const [view, setView] = useState(route?.params?.tab ?? 'you');
  return <Page><Heading size={27} style={{ marginBottom: 6 }}>Activity</Heading><Tabs tabs={VIEWS} now={view} onChange={setView} />{view === 'you' ? <ForYou /> : view === 'around' ? <Around /> : <News />}</Page>;
}

const when = (at: string) => { const d = (new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000; return d < 1 ? 'Today' : d < 2 ? 'Yesterday' : d < 7 ? 'This week' : 'Earlier'; };
/** Puts "Today", "This week" and "Earlier" between the rows. */
export function Dated<X extends { id: string }>({ items, at, children }: { items: X[]; at: (x: X) => string; children: (x: X) => ReactNode }) {
  return <View>{items.map((x, i) => { const now = when(at(x)); return <View key={x.id}>{(!i || when(at(items[i - 1]!)) !== now) && <Heading size={18} style={{ marginTop: i ? 18 : 0, marginBottom: 10 }}>{now}</Heading>}{children(x)}</View>; })}</View>;
}

function ForYou() {
  const { data: me } = useSession(), client = useQueryClient(), marked = useRef(false), nav = useNav();
  const q = useScreenQuery({ queryKey: ['notifications', me?.id], queryFn: () => api.notifications(), staleTime: 0 });
  // Clears the badge once the list has been seen, and keeps the "new" tint until the next visit.
  useEffect(() => { if (q.data && !marked.current) { marked.current = true; api.markNotificationsRead().then(() => client.invalidateQueries({ queryKey: ['badges'] }), () => {}); } }, [q.data, client]);
  return (
    <>
      <Load q={q}>{(ns) => ns.length ? <Dated items={ns} at={(n) => n.createdAt}>{(n) => { const s = sentence(n, me?.id); return (
        <Pressable accessibilityRole="link" onPress={() => { track('notification_open', { type: n.kind }); s.go(nav); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 12, marginBottom: 8, backgroundColor: n.read ? C.surface : C.soft }}>
          {n.actors[0] && <Avatar person={n.actors[0]} size={52} />}<View style={{ flex: 1 }}><T size={15} numberOfLines={3}>{s.text}</T><T size={13} color={C.muted}>{ago(n.createdAt)}</T></View>
          {n.work && <View style={{ width: 62, height: 62, borderRadius: 16, overflow: 'hidden' }}><Cover work={n.work} mini /></View>}
        </Pressable>); }}</Dated> : <Empty title="Nothing new" />}</Load>
      <T center style={{ marginTop: 24 }}><Go onPress={() => nav.navigate('Settings')}>Choose what you’re told about</Go></T>
    </>
  );
}

const useHappenings = () => { const { data: me } = useSession(); return useScreenQuery({ queryKey: ['happenings', me?.id], queryFn: () => api.happenings() }); };
function Around() {
  const { data: me } = useSession(), q = useHappenings(), nav = useNav(), { data: works } = useScreenQuery({ queryKey: ['d-works', me?.id, {}], queryFn: () => api.discoverWorks({}) });
  return <Load q={q}>{(h) => {
    // Work by people anywhere counts too, so that someone alone in their theatre or city still sees what others do.
    const near = [...h.activity, ...h.around], known = new Set(near.map((x) => x.work?.id)), far = (works ?? []).filter((w) => w.ownerId !== me?.id && !known.has(w.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30)
      .map((w): Happening => ({ id: `far-${w.id}`, kind: w.interpretsId ? 'interpretation' : 'work', at: w.createdAt, person: w.owner, theatre: null, work: w, challenge: null }));
    const all = [...near, ...far].filter((x, i, xs) => xs.findIndex((y) => y.id === x.id) === i).sort((a, b) => b.at.localeCompare(a.at));
    return <>
      {!h.city && <Row style={{ marginBottom: 20 }}><Button look="quiet" label="Add your city" onPress={() => nav.navigate('Settings')} /><Tip title="Your city">It shows you what’s happening nearby. You choose whether others see it.</Tip></Row>}
      {all.length ? <Dated items={all} at={(x) => x.at}>{(x) => <Happened items={[x]} />}</Dated> : <Empty title="Quiet for now" tip={`What other people share and do shows up here.`} />}
    </>;
  }}</Load>;
}
function News() {
  const { data: me } = useSession(), q = useHappenings(), [open, setOpen] = useState<'update' | 'news' | null>(null);
  return <>
    {me?.isAdmin && <Row style={{ marginBottom: 20 }}><Button look="soft" label="Post KALA news" onPress={() => setOpen('update')} /><Button look="quiet" label="Share arts news" onPress={() => setOpen('news')} /></Row>}
    <Load q={q}>{(h) => h.updates.length || h.news.length ? <>
      {h.updates.length > 0 && <View style={{ marginBottom: 36 }}><Updates updates={h.updates} /></View>}
      <Section title="From the arts world" show={h.news.length}><ArtsNews news={h.news} /></Section>
    </> : <Empty title="No news yet" />}</Load>
    {open && <PostUpdate kind={open} onClose={() => setOpen(null)} />}
  </>;
}
