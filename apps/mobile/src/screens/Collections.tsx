import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ArrowDown, ArrowUp, Lock, Pencil, Plus, Share2, Star, Trash2, X } from 'lucide-react-native';
import type { CollectionDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useScreenQuery, useSession, useShare } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { Banner, CollectionList, Cover } from '../components/cards';
import { CollectionForm } from '../components/dialogs';
import { Heading, T } from '../components/text';
import { Avatar, Button, Confirm, Empty, IconButton, Load, Page, Row, Sheet, Title } from '../components/ui';

export function Collections() {
  const { data: me } = useSession(), { act } = useAct(), nav = useNav(), [creating, setCreating] = useState(false);
  const q = useScreenQuery({ queryKey: ['my-collections', me?.id], queryFn: () => api.myCollections() });
  return (
    <Page>
      <Title sub="Rank what you love. Your order is what KALA learns from.">Your collections</Title>
      <Row style={{ marginBottom: 28 }}><Button icon={Plus} label="New collection" onPress={() => setCreating(true)} /></Row>
      <Load q={q}>{(cs) => cs.length ? <CollectionList cs={cs} owner={false} /> : <Empty title="Make your first collection" action={<Button label="Browse artworks" onPress={() => nav.navigate('Start', { screen: 'Discover', params: { tab: 'works' } })} />}>Find a few works you love, then put them in order.</Empty>}</Load>
      {creating && <Sheet title="New collection" onClose={() => setCreating(false)}><CollectionForm submit="Create collection" onSubmit={async (f) => { const id = await act(() => api.createCollection(f)); if (id) { track('collection_create', { source: 'page' }); setCreating(false); nav.push('Collection', { id }); } }} /></Sheet>}
    </Page>
  );
}

export function Collection({ route: { params: { id } } }: Props<'Collection'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['collection', id, me?.id], queryFn: () => api.collection(id) });
  return <Page><Load q={q}>{(c) => <Detail c={c} mine={c.ownerId === me?.id} admin={!!me?.isAdmin} visitor={!me} />}</Load></Page>;
}
function Detail({ c, mine, admin, visitor }: { c: CollectionDetail; mine: boolean; admin: boolean; visitor: boolean }) {
  const { act } = useAct(), nav = useNav(), share = useShare(), [order, setOrder] = useState(c.works), [open, setOpen] = useState<'edit' | 'delete' | null>(null), close = () => setOpen(null);
  useEffect(() => setOrder(c.works), [c.works]);
  const move = async (from: number, to: number) => {
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    setOrder(next); // Show the new order at once; go back if saving fails.
    if (!(await act(async () => { await api.reorderCollection(c.id, next.map((w) => w.id)); return true; }))) setOrder(order);
  };
  return (
    <>
      {visitor && <Banner text="Collect works like these and meet the people who made them." action="Join KALA" onPress={() => nav.navigate('SignIn')} style={{ marginBottom: 24 }} />}
      <Heading size={34}>{c.title}</Heading>{!!c.description && <T size={17} color={C.muted} style={{ marginTop: 8 }}>{c.description}</T>}
      <Pressable accessibilityRole="link" onPress={() => nav.push('Profile', { username: c.owner.username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 }}><Avatar person={c.owner} size={36} /><T w={500}>{c.owner.displayName}</T></Pressable>
      <Row style={{ marginTop: 10, gap: 6 }}>{!c.isPublic && <Lock size={15} color={C.muted} />}<T color={C.muted}>{plural(c.count, 'work')}{!c.isPublic && ', private'}{c.featured && ', featured by KALA'}</T></Row>
      <Row style={{ marginTop: 8, marginBottom: 24, gap: 4 }}>
        {c.isPublic && <Button look="quiet" icon={Share2} label="Share" onPress={() => share('collection', `/c/${c.id}`, c.title)} />}
        {mine && <><IconButton label="Edit collection" icon={Pencil} onPress={() => setOpen('edit')} /><IconButton label="Delete collection" icon={Trash2} onPress={() => setOpen('delete')} /></>}
        {admin && c.isPublic && <Button look="soft" icon={Star} label={c.featured ? 'Stop featuring' : 'Feature'} onPress={() => act(() => api.setFeatured(c.id, !c.featured), c.featured ? 'No longer featured.' : 'Now featured.')} />}
      </Row>
      {!order.length && <Empty title="Nothing here yet" action={mine ? <Button label="Find works to add" onPress={() => nav.navigate('Start', { screen: 'Discover', params: { tab: 'works' } })} /> : undefined} />}
      {mine && order.length > 1 && <T color={C.muted} style={{ marginBottom: 14 }}>Use the arrows to rank. Your favourite goes first.</T>}
      <View style={{ gap: 12 }}>{order.map((w, i) => (
        <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, padding: 12 }}>
          <T size={i ? 24 : 40} w={600} center color={i ? C.ink : C.terracotta} maxFontSizeMultiplier={1.1} style={{ width: i > 8 ? 34 : 28 }}>{i + 1}</T>
          <Pressable accessibilityRole="link" accessibilityLabel={w.title} onPress={() => nav.push('Work', { id: w.id })} style={{ width: i ? 80 : 112, height: i ? 80 : 112, borderRadius: 4, overflow: 'hidden' }}><Cover work={w} mini /></Pressable>
          <View style={{ flex: 1 }}><T size={i ? 17 : 20} w={600} numberOfLines={2}>{w.title}</T><T color={C.muted} numberOfLines={1}>{w.owner.displayName}</T>
            {mine && <View style={{ flexDirection: 'row', marginLeft: -12 }}><IconButton label={`Move ${w.title} up`} icon={ArrowUp} disabled={!i} onPress={() => move(i, i - 1)} /><IconButton label={`Move ${w.title} down`} icon={ArrowDown} disabled={i === order.length - 1} onPress={() => move(i, i + 1)} /><IconButton label={`Remove ${w.title}`} icon={X} onPress={() => act(() => api.setInCollection(c.id, w.id, false), 'Removed.')} /></View>}</View>
        </View>))}</View>
      {open === 'edit' && <Sheet title="Edit collection" onClose={close}><CollectionForm initial={c} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateCollection(c.id, f); return true; }, 'Saved.')) close(); }} /></Sheet>}
      {open === 'delete' && <Confirm title="Delete this collection?" action="Delete" onClose={close} onYes={() => { close(); act(async () => { await api.deleteCollection(c.id); nav.goBack(); }, 'Deleted.'); }}>The works in it stay on KALA. Only your list is removed.</Confirm>}
    </>
  );
}
