import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, Check as Tick, Lock, MapPin, Pencil, Plus } from 'lucide-react';
import type { EventCard, TheatreCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, at, day, useAct, useGate, useSession } from '../lib/api';
import { Button, Dialog, Field, IconButton } from './ui';

export const useEvents = (theatreId?: string, enabled = true) => {
  const { data: me } = useSession();
  return useQuery({ queryKey: ['events', theatreId ?? '', me?.id], queryFn: () => api.events(theatreId), enabled });
};

const part = (e: EventCard, o: Intl.DateTimeFormatOptions) => new Date(e.startsAt).toLocaleString('en-IN', o);

/** `inside` names the theatre when its own page already does. */
export function EventRow({ e, inside }: { e: EventCard; inside?: string }) {
  const { act } = useAct(), gate = useGate(), [open, setOpen] = useState(false);
  const go = () => gate(async () => { if (await act(async () => { await api.setGoing(e.id, !e.going); return true; }) && !e.going) track('event_going', {}); });
  return (
    <li className={`flex gap-4 rounded-2xl bg-surface p-4 sm:p-5 ${e.calledOff ? 'opacity-75' : ''}`}>
      <time dateTime={e.startsAt} className="flex size-16 shrink-0 flex-col items-center justify-center rounded-xl bg-ink text-white"><span className="text-sm text-marigold">{part(e, { weekday: 'short' })}</span><span className="text-xl leading-none title">{part(e, { day: 'numeric' })}</span><span className="text-sm">{part(e, { month: 'short' })}</span></time>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2"><h3 className="text-lg leading-snug break-words">{e.title}</h3>{e.canManage && <IconButton label={`Change ${e.title}`} className="-mt-2 -mr-2 text-muted" onClick={() => setOpen(true)}><Pencil size={18} /></IconButton>}</div>
        <p className="break-words"><span className="whitespace-nowrap">{part(e, { hour: 'numeric', minute: '2-digit' })}</span><span className="mx-1.5 text-muted"><MapPin size={15} className="inline" aria-label="at" /></span>{e.place}</p>
        {e.theatre.id !== inside && <p className="text-muted"><Link to={`/theatres/${e.theatre.id}`} className="underline underline-offset-4">{e.theatre.name}</Link>{e.membersOnly && <Lock size={14} className="ml-1.5 inline" aria-label="Members only" />}</p>}
        {e.about && <p className="mt-1 text-muted break-words whitespace-pre-line">{e.about}</p>}
        {e.calledOff ? <p className="mt-2 font-semibold text-danger">Called off</p> : <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"><Button look={e.going ? 'primary' : 'quiet'} aria-pressed={e.going} aria-label={`I’m going to ${e.title}`} onClick={go}>{e.going && <Tick size={18} />}I’m going</Button>{e.goingCount > 0 && <span className="text-muted">{e.goingCount} going</span>}</div>}
      </div>
      {open && <EventDialog theatre={{ ...e.theatre, visibility: e.membersOnly ? 'members' : 'public' }} event={e} onClose={() => setOpen(false)} />}
    </li>
  );
}

export const EventRows = ({ es, inside }: { es: EventCard[]; inside?: string }) => <ul className="grid items-start gap-4 lg:grid-cols-2">{es.map((e) => <EventRow key={e.id} e={e} inside={inside} />)}</ul>;

type Host = Pick<TheatreCard, 'id' | 'name' | 'visibility'>;

/** Adds an event, or changes one. With several theatres to choose from, give them as `hosts`. */
export function EventDialog({ theatre, hosts, event: e, onClose }: { theatre: Host; hosts?: Host[]; event?: EventCard; onClose: () => void }) {
  const { act } = useAct(), [host, setHost] = useState(theatre);
  const start = e ? new Date(e.startsAt) : null;
  const [f, setF] = useState({ title: e?.title ?? '', place: e?.place ?? '', about: e?.about ?? '', date: start ? day(start) : '', time: start ? start.toTimeString().slice(0, 5) : '17:00' });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const save = async () => {
    const ok = await act(() => api.saveEvent(host.id, { title: f.title, about: f.about, place: f.place, startsAt: at(f.date, f.time) }, e?.id), e ? 'Saved.' : 'Your event is up.');
    if (!ok) return;
    if (!e) track('event_create', {});
    onClose();
  };
  const callOff = async () => { if (await act(async () => { await api.callOffEvent(e!.id, !e!.calledOff); return true; }, e!.calledOff ? 'It’s on again.' : 'Called off. Everyone who was going sees that.')) onClose(); };
  return (
    <Dialog title={e ? 'Change the event' : 'Add an event'} onClose={onClose}>
      <form className="space-y-4" onSubmit={(x) => { x.preventDefault(); save(); }}>
        {hosts && hosts.length > 1 && <Field label="Whose event is it?">{(id) => <select id={id} className="field" value={host.id} onChange={(x) => setHost(hosts.find((h) => h.id === x.target.value)!)}>{hosts.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>}</Field>}
        <Field label="What is it?">{(id) => <input id={id} required className="field" maxLength={80} placeholder="Open mic night" value={f.title} onChange={(x) => set({ title: x.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Day">{(id) => <input id={id} type="date" required className="field" min={day(new Date())} value={f.date} onChange={(x) => set({ date: x.target.value })} />}</Field>
          <Field label="Time">{(id) => <input id={id} type="time" required className="field" value={f.time} onChange={(x) => set({ time: x.target.value })} />}</Field>
        </div>
        <Field label="Where?" hint={host.visibility === 'members' ? `Only members of ${host.name} can see this event and its place.` : 'Anyone can see this event and its place, without signing in too.'}>{(id) => <input id={id} required className="field" maxLength={80} placeholder="Open-air theatre, main campus" value={f.place} onChange={(x) => set({ place: x.target.value })} />}</Field>
        <Field label="Anything else? (optional)">{(id) => <textarea id={id} rows={3} className="field" maxLength={500} value={f.about} onChange={(x) => set({ about: x.target.value })} />}</Field>
        <Button type="submit" className="w-full">{e ? 'Save changes' : 'Add event'}</Button>
        {e && <Button look="bare" className="w-full" onClick={callOff}>{e.calledOff ? 'It’s on again' : 'Call it off'}</Button>}
      </form>
    </Dialog>
  );
}

/** For anyone who directs a theatre or a club. */
export function AddEvent({ theatres }: { theatres: TheatreCard[] }) {
  const [open, setOpen] = useState(false), hosts = theatres.filter((t) => t.role === 'director');
  if (!hosts[0]) return null;
  return <><Button onClick={() => setOpen(true)}><CalendarPlus size={19} />Add an event</Button>{open && <EventDialog theatre={hosts[0]} hosts={hosts} onClose={() => setOpen(false)} />}</>;
}

/** Any member of a theatre can start a club in it. With more than one theatre, they say which. */
export function StartClub({ theatres }: { theatres: TheatreCard[] }) {
  const navigate = useNavigate(), [open, setOpen] = useState(false), homes = theatres.filter((t) => t.role && !t.partOf);
  const to = (t: TheatreCard) => `/theatres/${t.id}?do=club`;
  if (!homes[0]) return null;
  return <><Button onClick={() => (homes.length > 1 ? setOpen(true) : navigate(to(homes[0]!)))}><Plus size={19} />Start a club</Button>
    {open && <Dialog title="In which theatre?" onClose={() => setOpen(false)}><ul className="space-y-2">{homes.map((t) => <li key={t.id}><Link to={to(t)} className="flex min-h-12 items-center rounded-xl bg-canvas px-4 font-medium hover:bg-green-soft">{t.name}</Link></li>)}</ul></Dialog>}</>;
}
