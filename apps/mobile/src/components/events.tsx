import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Check as Tick, Lock, MapPin, Pencil } from 'lucide-react-native';
import type { EventCard, TheatreCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, useAct, useGate, useScreenQuery, useSession } from '../lib/app';
import { useNav } from '../lib/nav';
import { C, HUES } from '../theme';
import { Shape } from './blocks';
import { Day, midnight } from './dialogs';
import { Heading, T } from './text';
import { Button, Field, IconButton, Input, Select, Sheet } from './ui';

/** `data` stays undefined while the database can't answer, and then nothing about events is shown. */
export const useEvents = (theatreId?: string, enabled = true) => {
  const { data: me } = useSession();
  return useScreenQuery({ queryKey: ['events', theatreId ?? '', me?.id], queryFn: () => api.events(theatreId), enabled, retry: 1 });
};

const part = (e: EventCard, o: Intl.DateTimeFormatOptions) => new Date(e.startsAt).toLocaleString('en-IN', o), clock = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
const DAYS = ['red', 'teal', 'plum', 'blue'] as const;

/** `inside` is the theatre whose page this is on, so its name isn't said again. */
export function Event({ e, inside }: { e: EventCard; inside?: string }) {
  const { act } = useAct(), gate = useGate(), nav = useNav(), [open, setOpen] = useState(false), h = HUES[DAYS[new Date(e.startsAt).getDate() % DAYS.length]!];
  const go = () => gate(async () => { if (await act(async () => { await api.setGoing(e.id, !e.going); return true; }) && !e.going) track('event_going', {}); });
  return (
    <View style={{ flexDirection: 'row', borderRadius: 24, overflow: 'hidden', backgroundColor: '#fff' }}>
      <View style={{ width: 78, backgroundColor: h.back, alignItems: 'center', paddingTop: 16, overflow: 'hidden' }}>
        <Shape still cut="quarter" size={74} color={h.a} style={{ left: 18, bottom: -22 }} />
        <T size={13} w={600} color={h.soft} maxFontSizeMultiplier={1.15}>{part(e, { weekday: 'short' })}</T><Heading size={34} color={h.ink} maxFontSizeMultiplier={1.15} style={{ lineHeight: 42 }}>{part(e, { day: 'numeric' })}</Heading><T size={13} w={600} color={h.soft} maxFontSizeMultiplier={1.15}>{part(e, { month: 'short' })}</T>
      </View>
      <View style={{ flex: 1, padding: 14, paddingBottom: 16, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Heading size={18} color={C.night} style={{ flex: 1 }}>{e.title}</Heading>{e.canManage && <View style={{ margin: -10, marginLeft: 0 }}><IconButton label={`Change ${e.title}`} icon={Pencil} color={HUES.cream.soft} onPress={() => setOpen(true)} /></View>}</View>
        <T w={600} color={C.night}>{clock(new Date(e.startsAt))}</T>
        <View style={{ flexDirection: 'row', gap: 5 }}><View style={{ paddingTop: 3 }}><MapPin size={15} color={HUES.cream.soft} /></View><T color={C.night} style={{ flex: 1 }}>{e.place}</T></View>
        {e.theatre.id !== inside && <Pressable accessibilityRole="link" hitSlop={8} onPress={() => nav.push('Theatre', { id: e.theatre.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T size={13} color={HUES.cream.soft} style={{ textDecorationLine: 'underline', flexShrink: 1 }}>{e.theatre.name}</T>{e.membersOnly && <Lock size={13} color={HUES.cream.soft} />}</Pressable>}
        {!!e.about && <T size={13} color={HUES.cream.soft}>{e.about}</T>}
        {e.calledOff ? <T w={700} color={C.terracotta} style={{ marginTop: 4 }}>Called off</T> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6, marginTop: 8 }}>
          <Button look={e.going ? 'primary' : 'night'} icon={e.going ? Tick : undefined} label="I’m going" accessibilityLabel={e.going ? `You’re going to ${e.title}. Change that` : `I’m going to ${e.title}`} onPress={go} />{e.goingCount > 0 && <T size={13} color={HUES.cream.soft}>{e.goingCount} going</T>}</View>}
      </View>
      {open && <EventSheet hosts={[{ ...e.theatre, visibility: e.membersOnly ? 'members' : 'public' }]} event={e} onClose={() => setOpen(false)} />}
    </View>
  );
}
export const EventList = ({ es, inside }: { es: EventCard[]; inside?: string }) => <View style={{ gap: 14 }}>{es.map((e) => <Event key={e.id} e={e} inside={inside} />)}</View>;

/** Every half hour, and the minute an event already has. */
const times = (own: number) => [...new Set([...Array.from({ length: 48 }, (_, i) => ((i + 10) % 48) * 30), own])].map((m) => [String(m), clock(new Date(2027, 0, 1, 0, m))] as const);

/** Adds an event, or changes one. The first of `hosts` is chosen to begin with. */
export function EventSheet({ hosts, event: e, onClose }: { hosts: Pick<TheatreCard, 'id' | 'name' | 'visibility'>[]; event?: EventCard; onClose: () => void }) {
  const { act } = useAct(), [id, setId] = useState(hosts[0]!.id), host = hosts.find((h) => h.id === id)!, start = e && new Date(e.startsAt), own = start ? start.getHours() * 60 + start.getMinutes() : 17 * 60;
  const [f, setF] = useState({ title: e?.title ?? '', place: e?.place ?? '', about: e?.about ?? '', day: midnight(start ?? new Date(), start ? 0 : 1), at: own }), set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p })), [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, done: string) => { setBusy(true); const ok = await act(async () => { await work(); return true; }, done); setBusy(false); if (ok) onClose(); return ok; };
  const save = async () => {
    const startsAt = new Date(f.day); startsAt.setHours(0, f.at, 0, 0);
    if (await run(() => api.saveEvent(id, { title: f.title, about: f.about, place: f.place, startsAt: startsAt.toISOString() }, e?.id), e ? 'Saved.' : 'Your event is up.') && !e) track('event_create', {});
  };
  return (
    <Sheet title={e ? 'Change the event' : 'Add an event'} onClose={onClose}>
      {hosts.length > 1 && <Field label="Whose event is it?"><Select label="Whose event is it?" value={id} options={hosts.map((h) => [h.id, h.name] as const)} onChange={setId} /></Field>}
      <Field label="What is it?"><Input accessibilityLabel="What is it?" maxLength={80} placeholder="Open mic night" value={f.title} onChangeText={(title) => set({ title })} /></Field>
      <Day label="Day" value={f.day} onChange={(day) => set({ day: day < midnight(new Date()) ? midnight(new Date()) : day })} />
      <Field label="Time"><Select label="Time" value={String(f.at)} options={times(own)} onChange={(m) => set({ at: Number(m) })} /></Field>
      <Field label="Where?" hint={host.visibility === 'members' ? `Only members of ${host.name} can see this event and its place.` : 'Anyone can see this event and its place, without signing in too.'}><Input accessibilityLabel="Where?" maxLength={80} placeholder="Open-air theatre, main campus" value={f.place} onChangeText={(place) => set({ place })} /></Field>
      <Field label="Anything else? (optional)"><Input accessibilityLabel="Anything else?" rows={3} maxLength={500} value={f.about} onChangeText={(about) => set({ about })} /></Field>
      <Button wide big busy={busy} label={e ? 'Save changes' : 'Add event'} onPress={save} />
      {e && <Button look="bare" wide disabled={busy} label={e.calledOff ? 'It’s on again' : 'Call it off'} onPress={() => run(() => api.callOffEvent(e.id, !e.calledOff), e.calledOff ? 'It’s on again.' : 'Called off. Everyone who was going sees that.')} />}
    </Sheet>
  );
}
