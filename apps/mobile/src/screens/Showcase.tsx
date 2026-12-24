import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { ArrowLeft, ArrowRight, Eye, Ellipsis, Pencil, Share2, Trash2, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ShowcaseDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useScreenQuery, useSession, useShare } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { BAR, Bar, Beam, Shown } from '../components/shown';
import { Names, ShowcaseForm, showDates } from '../components/together';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Confirm, IconButton, Load, Menu, Page } from '../components/ui';

export function Showcase({ route: { params: { id } } }: Props<'Showcase'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['showcase', id, me?.id], queryFn: () => api.showcase(id) });
  return q.data ? <Walk key={q.data.id} s={q.data} /> : <Page><Load q={q}>{() => null}</Load></Page>;
}

/** Sideways from one work to the next: the way in, one room for each work, and the people at the end. */
function Walk({ s }: { s: ShowcaseDetail }) {
  const { data: me } = useSession(), { act } = useAct(), nav = useNav(), share = useShare(), inset = useSafeAreaInsets(), { width, height } = useWindowDimensions();
  const [at, setAt] = useState(0), [open, setOpen] = useState<'menu' | 'edit' | 'delete' | null>(null), [leaving, setLeaving] = useState<string | null>(null), close = () => setOpen(null);
  const line = useRef<ComponentRef<typeof ScrollView>>(null), last = s.rooms.length + 1, people = [...new Map(s.rooms.flatMap(({ work: w }) => [w.owner, ...w.makers]).map((p) => [p.id, p])).values()];
  const go = (to: number) => { line.current?.scrollTo({ x: to * width, animated: true }); setAt(to); }, shareIt = () => share('theatre', `/showcases/${s.id}`, s.title);
  const wall = { paddingHorizontal: 16, paddingTop: inset.top + BAR, paddingBottom: 30, gap: 14, flexGrow: 1 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: C.canvas }}>
      <ScrollView ref={line} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={64} onScroll={(e) => { const x = e.nativeEvent.contentOffset.x / width, near = Math.round(x); if (Math.abs(x - near) < 0.1 && near !== at) setAt(Math.min(last, Math.max(0, near))); }} style={{ flex: 1 }}>
        <ScrollView style={{ width }} contentContainerStyle={[wall, { justifyContent: 'center' }]}>
          {s.theatre && <T size={17} color={C.main}>A showcase at <Go size={17} onPress={() => nav.push('Theatre', { id: s.theatre!.id })}>{s.theatre.name}</Go></T>}
          <Heading size={44} style={{ lineHeight: 48 }}>{s.title}</Heading>
          {!!s.statement && <T size={19} style={{ lineHeight: 28 }}>{s.statement}</T>}
          <T color={C.muted}>{showDates(s)}. {plural(s.count, 'work')} by {plural(people.length, 'person', 'people')}.</T>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            {s.rooms.length > 0 && <Button big label="Walk in" after={ArrowRight} onPress={() => go(1)} style={{ flex: 1 }} />}
            {s.state !== 'planned' && <Button big look="quiet" icon={Share2} label="Share" onPress={shareIt} style={{ flex: 1 }} />}
            {s.canManage && <IconButton label="More about this showcase" icon={Ellipsis} onPress={() => setOpen('menu')} />}
          </View>
          <Beam wide={width} />
        </ScrollView>
        {s.rooms.map(({ work: w, mediaUrl, label }, i) => (
          <ScrollView key={w.id} style={{ width }} contentContainerStyle={wall}>
            {w.mediaKind === 'text' && <Beam wide={width} />}
            {Math.abs(at - i - 1) < 2 && <View style={{ marginHorizontal: -16 }}><Shown w={w} still={at !== i + 1} url={mediaUrl} wide={width} tall={height * 0.45} onPlay={() => track('video_play', { discipline: w.discipline })} /></View>}
            <View><Heading center size={30} style={{ lineHeight: 36 }}>{w.title}</Heading><T center size={16} color={C.muted}>by <Names w={w} me={me?.id} size={16} />{w.interprets && s.rooms.some((r) => r.work.id === w.interprets!.id) && `, answering “${w.interprets.title}”`}</T></View>
            {!!label && <T size={18} style={{ lineHeight: 27, borderLeftWidth: 3, borderColor: C.main, paddingLeft: 14 }}>{label}</T>}
            <Button wide big look="quiet" icon={Eye} label={w.answered || w.ownerId === me?.id ? 'Look closer' : 'Say what you saw'} onPress={() => nav.push('Work', { id: w.id })} />
            {w.ownerId === me?.id && <Button look="bare" wide icon={X} label="Take my work out" onPress={() => setLeaving(w.id)} />}
            {w.mediaKind !== 'text' && <Beam wide={width} />}
          </ScrollView>))}
        <ScrollView style={{ width }} contentContainerStyle={[wall, { justifyContent: 'center' }]}>
          <Heading size={34}>Made by</Heading>
          <View style={{ gap: 4 }}>{people.map((p) => <Pressable key={p.id} accessibilityRole="link" onPress={() => nav.push('Profile', { username: p.username })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 66 }}><Avatar person={p} size={50} /><T size={19} w={600}>{p.displayName}</T></Pressable>)}</View>
          {s.state !== 'planned' && <Button wide big icon={Share2} label="Share this showcase" onPress={shareIt} />}
          {s.theatre && <Button wide big look="quiet" label={`Visit ${s.theatre.name}`} onPress={() => nav.push('Theatre', { id: s.theatre!.id })} />}
          <Beam wide={width} />
        </ScrollView>
      </ScrollView>
      <Bar />
      {at > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: C.line, paddingHorizontal: 10, paddingTop: 6, paddingBottom: inset.bottom + 6 }}>
        <IconButton label="The one before" icon={ArrowLeft} onPress={() => go(at - 1)} />
        <T center w={600} color={C.muted} accessibilityLiveRegion="polite" style={{ flex: 1 }}>{at < last ? `${at} of ${s.rooms.length}` : 'The end'}</T>
        <IconButton label="The next one" icon={ArrowRight} color={C.main} disabled={at === last} onPress={() => go(at + 1)} />
      </View>}
      {open === 'menu' && <Menu title={s.title} onClose={close} items={[{ label: 'Edit showcase', icon: Pencil, onPress: () => setOpen('edit') }, { label: 'Delete showcase', icon: Trash2, danger: true, onPress: () => setOpen('delete') }]} />}
      {open === 'edit' && s.theatre && <ShowcaseForm theatreId={s.theatre.id} initial={s} onClose={close} onSaved={close} />}
      {open === 'delete' && <Confirm title="Delete this showcase?" action="Delete" onClose={close} onYes={() => { close(); act(async () => { await api.deleteShowcase(s.id); nav.goBack(); }, 'Deleted.'); }}>The works stay on KALA. This page and the words written for it are gone for good. To end it and keep the page, choose a last day instead.</Confirm>}
      {leaving && <Confirm title="Take your work out?" action="Take it out" onClose={() => setLeaving(null)} onYes={() => { const id = leaving; setLeaving(null); act(() => api.leaveShowcase(s.id, id), 'Your work is out of this showcase.'); }}>It stays on KALA and on your page. Only a director can put it back in.</Confirm>}
    </View>
  );
}
