import { useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, View } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Brush, Flag, Send } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Message, Profile } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, plural, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { ReportSheet } from '../components/dialogs';
import { Go, T } from '../components/text';
import { Avatar, Button, Empty, IconButton, Input, Load, Page, Title } from '../components/ui';

export function Messages() {
  const { data: me } = useSession(), nav = useNav(), [find, setFind] = useState(''), term = find.trim().toLocaleLowerCase();
  const q = useScreenQuery({ queryKey: ['conversations', me?.id], queryFn: () => api.conversations(), refetchInterval: 15_000, staleTime: 0 });
  const { data: badges } = useQuery({ queryKey: ['badges'], queryFn: () => api.badges() });
  return (
    <Page>
      <Title>Messages</Title>
      {!!badges?.requests && <Pressable accessibilityRole="link" onPress={() => nav.navigate('Connections')} style={{ borderRadius: 22, backgroundColor: C.main, padding: 18, marginBottom: 12 }}><T head size={20} color={C.night}>{plural(badges.requests, 'person wants', 'people want')} to connect with you</T></Pressable>}
      <Load q={q}>{(cards) => {
        const shown = cards.filter((c) => `${c.person.displayName} ${c.person.username}`.toLocaleLowerCase().includes(term));
        if (!cards.length) return <Empty title="No conversations yet" action={<Button label="Find people" onPress={() => nav.navigate('Discover', { tab: 'artists' })} />}>You can write to people once you’re connected.</Empty>;
        return <>
          {cards.length > 5 && <Input accessibilityLabel="Search people" placeholder="Search people" autoCorrect={false} value={find} onChangeText={setFind} />}
          {shown.map((c) => (
            <Pressable key={c.person.id} accessibilityRole="link" onPress={() => nav.push('Conversation', { username: c.person.username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, backgroundColor: c.unread ? C.soft : C.surface, padding: 14, marginTop: 10 }}>
              <Avatar person={c.person} size={58} />
              <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><T head size={20} numberOfLines={1} style={{ flex: 1 }}>{c.person.displayName}</T>{c.last && <T size={14} color={C.muted}>{ago(c.last.createdAt)}</T>}</View>
                <T numberOfLines={1} w={c.unread ? 500 : 400} color={c.unread ? C.ink : C.muted}>{c.last ? `${c.last.mine ? 'You: ' : ''}${c.last.body}` : 'Say hello'}</T></View>
              {c.unread > 0 && <View accessibilityLabel={`${c.unread} new`} style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, backgroundColor: C.main, alignItems: 'center', justifyContent: 'center' }}><T size={13} w={700} color={C.night} maxFontSizeMultiplier={1}>{c.unread}</T></View>}
            </Pressable>))}
          {!shown.length && <T center color={C.muted} style={{ padding: 24 }}>Nobody by that name.</T>}
        </>;
      }}</Load>
    </Page>
  );
}

const STEP = 60;
function dayName(at: string) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : new Date(at).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
}
const dayOf = (at: string) => new Date(at).toDateString();

export function Conversation({ route: { params: { username } }, navigation }: Props<'Conversation'>) {
  const client = useQueryClient(), { data: me } = useSession(), nav = useNav(), header = useHeaderHeight(), inset = useSafeAreaInsets();
  const [most, setMost] = useState(STEP), [reporting, setReporting] = useState<Message | null>(null);
  const q = useScreenQuery({ queryKey: ['conversation', me?.id, username, most], queryFn: () => api.conversation(username, most), refetchInterval: 5_000, staleTime: 0, placeholderData: keepPreviousData });
  const newest = q.data?.messages.at(-1), person = q.data?.person;
  useLayoutEffect(() => { navigation.setOptions({ headerRight: q.data?.canSend ? () => <IconButton label={`Add something you made with ${person!.displayName}`} icon={Brush} onPress={() => nav.push('Share', { with: username })} /> : undefined, headerTitle: () => person ? <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 260 }}><Avatar person={person} size={34} /><T w={600} numberOfLines={1} style={{ flexShrink: 1 }}>{person.displayName}</T></Pressable> : <View /> }); }, [person, q.data?.canSend, navigation, nav, username]);
  useEffect(() => {
    if (!person || !newest || newest.mine) return;
    api.markConversationRead(person.id).then(() => { client.invalidateQueries({ queryKey: ['badges'] }); client.invalidateQueries({ queryKey: ['conversations'] }); }, () => {});
  }, [person?.id, newest?.id, client]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q.data || !person) return <Page><Load q={q}>{() => null}</Load></Page>;
  const { canSend, hasMore } = q.data, list = [...q.data.messages].reverse(); // The list is drawn upwards from the newest.
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={header} style={{ flex: 1, backgroundColor: C.canvas }}>
      {list.length ? <FlatList inverted data={list} keyExtractor={(m) => m.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }} onEndReached={() => { if (hasMore && !q.isPlaceholderData) setMost(most + STEP); }}
        ListFooterComponent={hasMore ? <ActivityIndicator color={C.main} style={{ margin: 12 }} /> : undefined}
        renderItem={({ item: m, index }) => {
          const before = list[index + 1], newDay = !before || dayOf(before.createdAt) !== dayOf(m.createdAt), close = !newDay && before.mine === m.mine;
          return (
            <View>
              {newDay && <T size={14} center color={C.muted} style={{ marginVertical: 14 }}>{dayName(m.createdAt)}</T>}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: m.mine ? 'flex-end' : 'flex-start', marginTop: close ? 3 : 10 }}>
                <View accessible accessibilityLabel={`${m.mine ? 'You' : person.displayName}: ${m.body}`} style={{ maxWidth: '80%', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: m.mine ? C.main : C.soft, [m.mine ? 'borderBottomRightRadius' : 'borderBottomLeftRadius']: 6 }}>
                  <T selectable color={m.mine ? C.night : C.ink}>{m.body}</T>
                  <T size={12} color={m.mine ? 'rgba(23,18,46,0.75)' : C.muted} style={{ textAlign: m.mine ? 'right' : 'left' }}>{new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</T>
                </View>
                {!m.mine && <IconButton label="Report this message" icon={SmallFlag} onPress={() => setReporting(m)} />}
              </View>
            </View>
          );
        }} /> : <View style={{ flex: 1, padding: 32, justifyContent: 'center' }}><T size={17} center color={C.muted}>{canSend ? `You’re connected with ${person.displayName}. Say what you’d like to make, or what you liked in their work.` : 'No messages here.'}</T></View>}
      <View style={{ borderTopWidth: 1, borderColor: C.line, paddingBottom: inset.bottom }}>{canSend ? <Compose to={person} /> : <T center color={C.muted} style={{ padding: 18 }}>You can write to each other when you’re connected. <Go onPress={() => nav.push('Profile', { username })}>See their profile</Go></T>}</View>
      {reporting && <ReportSheet type="message" id={reporting.id} what="this message" hint="Moderators will see this one message, not the rest of your conversation. To stop hearing from someone, block them on their profile." onClose={() => setReporting(null)} />}
    </KeyboardAvoidingView>
  );
}
const SmallFlag = () => <Flag size={15} color={C.muted} />;

function Compose({ to }: { to: Profile }) {
  const [body, setBody] = useState(''), [busy, setBusy] = useState(false), { act } = useAct();
  const send = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    if (await act(async () => { await api.sendMessage(to.id, body); return true; })) { track('message_send', {}); setBody(''); }
    setBusy(false);
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10 }}>
      <Input accessibilityLabel={`Write to ${to.displayName}`} multiline maxLength={2000} placeholder="Write a message" value={body} onChangeText={setBody} style={{ flex: 1, maxHeight: 140 }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!body.trim() || busy} onPress={send} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.main, opacity: !body.trim() || busy ? 0.5 : 1 }}>{busy ? <ActivityIndicator color={C.night} /> : <Send size={20} color={C.night} />}</Pressable>
    </View>
  );
}
