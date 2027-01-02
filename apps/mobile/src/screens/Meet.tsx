import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { Suggestion } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C } from '../theme';
import { Crest } from '../components/cards';
import { T } from '../components/text';
import { Avatar, Button, Empty, Load, Page, Picture, Title } from '../components/ui';
import { HelloSheet } from '../components/views';

const CARD = { borderRadius: 22, backgroundColor: C.surface, padding: 16, gap: 14 } as const, HEAD = { flexDirection: 'row', alignItems: 'center', gap: 14 } as const;
/** Three people or groups who fit, each one tap away. */
export function Meet() {
  const { data: me } = useSession(), nav = useNav();
  // The same three stay on screen while the member writes to them.
  const q = useScreenQuery({ queryKey: ['suggestions', me?.id], queryFn: () => api.suggestions(), staleTime: Infinity, refetchOnMount: 'always' }), [kept, setKept] = useState<Suggestion[]>();
  if (q.data && !kept) setKept(q.data);
  return (
    <Page>
      <Title tip="Chosen from what you make and love. We’ve written a hello for you, and you can change it before you send it.">People who fit</Title>
      <Load q={q}>{(now) => { const list = kept ?? now; return list.length ? <View style={{ gap: 16 }}>{list.map((s) => s.kind === 'person' ? <Person key={s.person.id} s={s} /> : <Group key={s.theatre.id} s={s} />)}<Button look="quiet" wide label="Look for more people" onPress={() => nav.navigate('Discover', { tab: 'artists' })} /></View> : <Empty title="Nobody new just now" tip="As more people join, KALA finds the ones who fit you." action={<Button label="Find a theatre" onPress={() => nav.navigate('AllTheatres')} />} />; }}</Load>
    </Page>
  );
}

function Person({ s }: { s: Extract<Suggestion, { kind: 'person' }> }) {
  const nav = useNav(), { data: me } = useSession(), [editing, setEditing] = useState(false), p = s.person, covers = p.recentWorks.filter((w) => w.thumbUrl).slice(0, 3);
  const { data: live } = useScreenQuery({ queryKey: ['profile', p.username, me?.id], queryFn: () => api.profile(p.username) }), sent = !!live && live.connection !== 'none';
  return (
    <View style={CARD}>
      <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: p.username })} style={HEAD}><Avatar person={p} size={58} /><View style={{ flex: 1 }}><T head size={18}>{p.displayName}</T><T size={13} color={C.main}>{s.why}</T></View></Pressable>
      {covers.length > 0 && <View style={{ flexDirection: 'row', gap: 4, height: 96, borderRadius: 14, overflow: 'hidden' }}>{covers.map((w) => <Picture key={w.id} uri={w.thumbUrl!} style={{ flex: 1, height: 96 }} />)}</View>}
      {sent ? <T center w={600} color={C.muted} style={{ paddingVertical: 12 }}>{live.connection === 'connected' ? 'You’re connected' : 'Hello sent'}</T> : <Button wide label="Say hello" accessibilityLabel={`Say hello to ${p.displayName}`} onPress={() => setEditing(true)} />}
      {editing && <HelloSheet person={p} reason={s.reason} hello={s.hello} source="suggestion" onClose={() => setEditing(false)} />}
    </View>
  );
}

function Group({ s }: { s: Extract<Suggestion, { kind: 'theatre' }> }) {
  const { act } = useAct(), nav = useNav(), { data: me } = useSession(), t = s.theatre;
  const { data: live } = useScreenQuery({ queryKey: ['theatre', t.id, me?.id], queryFn: () => api.theatre(t.id) });
  const join = async () => { if (await act(async () => { await api.joinTheatre(t.id); return true; }, `Welcome to ${t.name}.`)) track('theatre_join', { kind: t.kind, invited: false }); };
  return (
    <View style={CARD}>
      <Pressable accessibilityRole="link" onPress={() => nav.push('Theatre', { id: t.id })} style={HEAD}><Crest t={t} size={58} /><View style={{ flex: 1 }}><T head size={18}>{t.name}</T><T size={13} color={C.main}>{s.why}</T></View></Pressable>
      <T color={C.muted}>{plural(t.memberCount, 'member')}</T>
      {live?.role ? <Button look="quiet" wide label="See their canvas" onPress={() => nav.push('Theatre', { id: t.id })} /> : <Button wide label="Join" accessibilityLabel={`Join ${t.name}`} onPress={join} />}
    </View>
  );
}
