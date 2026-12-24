import { useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { ExternalLink, Newspaper, Theater, Trash2 } from 'lucide-react-native';
import type { Happening, Update } from '@kala/types';
import type { UpdateFields } from '@kala/schemas';
import { ago, api, useAct } from '../lib/app';
import { useNav } from '../lib/nav';
import { C, hang } from '../theme';
import { Cover } from './cards';
import { Tile } from './Logo';
import { Go, T } from './text';
import { Avatar, Button, Field, IconButton, Input, Sheet } from './ui';

const site = (link: string) => link.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0]!;
const visit = (link: string) => { if (/^https?:\/\//i.test(link)) Linking.openURL(link).catch(() => {}); };
const Remove = ({ u }: { u: Update }) => {
  const { act } = useAct();
  return <IconButton label="Remove this post" icon={Trash2} color={C.muted} onPress={() => act(() => api.deleteUpdate(u.id), 'Removed.')} />;
};

/** Announcements. `inside` leaves out the name of the theatre they're from. */
export function Updates({ updates, inside }: { updates: Update[]; inside?: boolean }) {
  const nav = useNav();
  return <View>{updates.map((u, i) => (
    <View key={u.id} style={{ flexDirection: 'row', gap: 12, paddingTop: i ? 14 : 0, paddingBottom: i < updates.length - 1 ? 14 : 0, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
      {u.theatre ? <Avatar person={u.author} size={42} /> : <View style={{ borderRadius: 11, overflow: 'hidden', width: 42, height: 42 }}><Tile letter={1} size={42} /></View>}
      <View style={{ flex: 1 }}>
        <T size={15} color={C.muted}>{u.theatre && !inside ? <T size={15} w={600} accessibilityRole="link" onPress={() => nav.push('Theatre', { id: u.theatre!.id })}>{u.theatre.name}</T> : <T size={15} w={600}>{u.theatre ? u.author.displayName : 'KALA'}</T>}, {ago(u.createdAt)}</T>
        <T size={17} style={{ marginTop: 3 }}>{u.body}</T>
        {!!u.link && <Go numberOfLines={1} onPress={() => visit(u.link)} style={{ paddingVertical: 8 }}>{site(u.link)}</Go>}
      </View>
      {u.canDelete && <Remove u={u} />}
    </View>))}</View>;
}

/** Stories on other websites, chosen by KALA's moderators: a headline, where it's from, and a link. */
export const ArtsNews = ({ news }: { news: Update[] }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 14, gap: 14 }}>{news.map((n) => (
    <View key={n.id} style={[{ width: 270, borderRadius: 16, backgroundColor: C.surface }, hang]}>
      <Pressable accessibilityRole="link" accessibilityHint="Opens another website" onPress={() => visit(n.link)} style={{ flex: 1, padding: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Newspaper size={16} color={C.muted} /><T size={15} color={C.muted} numberOfLines={1} style={{ flex: 1 }}>{site(n.link)}</T></View>
        <T size={19} w={600} style={{ marginTop: 6 }}>{n.body}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 'auto', paddingTop: 14 }}><T size={15} color={C.muted}>{ago(n.createdAt)}</T><ExternalLink size={14} color={C.muted} /></View>
      </Pressable>
      {n.canDelete && <View style={{ position: 'absolute', right: 6, bottom: 6 }}><Remove u={n} /></View>}
    </View>))}</ScrollView>
);

function told(h: Happening, inside: boolean, nav: ReturnType<typeof useNav>): { go: () => void; text: ReactNode } {
  const who = h.person && <T w={600}>{h.person.displayName}</T>, at = !inside && h.theatre ? ` at ${h.theatre.name}` : '';
  const work = () => { if (h.work) nav.push('Work', { id: h.work.id }); };
  switch (h.kind) {
    case 'work': return { go: work, text: <>{who} shared “{h.work?.title}”{at}</> };
    case 'interpretation': return { go: work, text: <>{who} answered {h.work?.interprets ? `“${h.work.interprets.title}”` : 'a work'} with “{h.work?.title}”{at}</> };
    case 'challenge': return { go: () => { if (h.challenge) nav.push('Challenge', { id: h.challenge.id }); }, text: <>New challenge{at}: <T w={600}>{h.challenge?.title}</T></> };
    case 'joined': return { go: () => { if (h.person) nav.push('Profile', { username: h.person.username }); }, text: <>{who} joined{!inside && h.theatre ? ` ${h.theatre.name}` : ''}</> };
    case 'theatre': return { go: () => { if (h.theatre) nav.push('Theatre', { id: h.theatre.id }); }, text: <><T w={600}>{h.theatre?.name}</T> opened</> };
  }
}
export function Happened({ items, inside = false }: { items: Happening[]; inside?: boolean }) {
  const nav = useNav();
  return <View>{items.map((h) => { const { go, text } = told(h, inside, nav); return (
    <Pressable key={h.id} accessibilityRole="link" onPress={go} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
      {h.person ? <Avatar person={h.person} size={52} /> : <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink }}><Theater size={20} color={C.marigold} /></View>}
      <View style={{ flex: 1 }}><T size={17} numberOfLines={3}>{text}</T><T size={14} color={C.muted}>{ago(h.at)}</T></View>
      {h.work && <View style={{ width: 58, height: 58, borderRadius: 8, overflow: 'hidden' }}><Cover work={h.work} mini /></View>}
    </Pressable>); })}</View>;
}

/** Directors write to their theatre. Moderators write as KALA, or point to a story elsewhere. */
export function PostUpdate({ kind, theatre, onClose }: { kind: UpdateFields['kind']; theatre?: { id: string; name: string }; onClose: () => void }) {
  const { act } = useAct(), [body, setBody] = useState(''), [link, setLink] = useState(''), [busy, setBusy] = useState(false), news = kind === 'news';
  const post = async () => {
    setBusy(true);
    if (await act(async () => { await api.postUpdate({ kind, body, link: link.trim() }, theatre?.id); return true; }, 'Posted.')) onClose(); else setBusy(false);
  };
  const address = <Field label={news ? 'Link to the story' : 'Link (optional)'}><Input accessibilityLabel={news ? 'Link to the story' : 'Link'} keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={500} placeholder="https://" value={link} onChangeText={setLink} /></Field>;
  return (
    <Sheet title={news ? 'Share arts news' : theatre ? `News for ${theatre.name}` : 'News from KALA'} onClose={onClose}>
      {news && address}
      {news ? <Field label="Headline" hint="Write it in a few words of your own. Readers go to the website for the rest."><Input accessibilityLabel="Headline" maxLength={200} value={body} onChangeText={setBody} /></Field>
        : <Field label="What’s the news?" hint={theatre ? 'A meeting, a show, a thank-you. Members see it on their homepage.' : 'Every member sees it on their homepage.'}><Input accessibilityLabel="What’s the news?" autoFocus rows={5} maxLength={1000} value={body} onChangeText={setBody} /></Field>}
      {!news && address}
      <Button wide busy={busy} disabled={!body.trim()} label="Post" onPress={post} />
    </Sheet>
  );
}
