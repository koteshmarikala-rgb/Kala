import { useState } from 'react';
import { View } from 'react-native';
import { Ellipsis, Move, Pencil, Plus, Trash2 } from 'lucide-react-native';
import type { PlaceDetail } from '@kala/types';
import { api, plural, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { Apart } from '../components/cards';
import { MovePlace, PlaceForm } from '../components/places';
import { Go, Heading, T } from '../components/text';
import { Button, Confirm, Empty, IconButton, Load, Menu, Page } from '../components/ui';

/** One place in a theatre, and everything made there. */
export function Place({ route: { params } }: Props<'Place'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['place', params.id, me?.id], queryFn: () => api.place(params.id) });
  return <Page><Load q={q}>{(p) => <Here p={p} />}</Load></Page>;
}
function Here({ p }: { p: PlaceDetail }) {
  const nav = useNav(), { act } = useAct(), gate = useGate(), [open, setOpen] = useState<'menu' | 'name' | 'move' | 'remove' | null>(null), close = () => setOpen(null);
  const add = <Button big wide icon={Plus} label="Add something made here" onPress={() => gate(() => nav.push('Share', { theatre: p.theatreId, place: p.id }))} />;
  return (
    <View style={{ gap: 18 }}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Heading size={27} style={{ flex: 1, lineHeight: 32 }}>{p.name}</Heading>{p.canManage && <IconButton label="Change this place" icon={Ellipsis} onPress={() => setOpen('menu')} />}</View>
        <T color={C.muted} style={{ marginTop: 4 }}>{p.count > 0 && `${plural(p.count, 'work')} made here, `}{p.theatre && <>{p.count ? 'at ' : 'At '}<Go onPress={() => nav.push('Theatre', { id: p.theatreId })}>{p.theatre.name}</Go></>}</T>
      </View>
      {p.works.length ? <><Apart works={p.works} />{add}</> : <Empty title="Nothing from here yet" action={add} tip="The first piece made here puts a picture on the map." />}
      {open === 'menu' && <Menu title={p.name} onClose={close} items={[{ label: 'Move it on the map', icon: Move, onPress: () => setOpen('move') }, { label: 'Rename', icon: Pencil, onPress: () => setOpen('name') }, { label: 'Take it off the map', icon: Trash2, danger: true, onPress: () => setOpen('remove') }]} />}
      {open === 'name' && <PlaceForm theatreId={p.theatreId} place={p} onClose={close} />}
      {open === 'move' && <MovePlace theatreId={p.theatreId} id={p.id} onClose={close} />}
      {open === 'remove' && <Confirm title={`Take ${p.name} off the map?`} action="Take it off" onClose={close} onYes={() => { close(); act(async () => { await api.deletePlace(p.id); nav.goBack(); }, 'It’s off the map.'); }}>Everything made here stays in KALA, without a place.</Confirm>}
    </View>
  );
}
