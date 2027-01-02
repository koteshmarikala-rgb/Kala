import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Check as Tick, Minus, Plus } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { AI_USES, CONNECTION_REASONS, DISCIPLINES, REPORT_REASONS, THEATRE_KINDS, type AiUse, type Challenge, type Collection, type ConnectionReason, type Discipline, type Profile, type ReportReason, type ReportTarget, type Theatre, type TheatreKind, type WorkCard } from '@kala/types';
import type { ChallengeFields, TheatreFields, WorkFields } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, flip, plural, TIMES, useAct, useSession } from '../lib/app';
import { C } from '../theme';
import { T } from './text';
import { Button, Check, Chip, Chips, Field, IconButton, Input, Notice, Picture, Radio, Select, Sheet } from './ui';

/** A new one can belong to a theatre, whose members then curate it together. `theatreId` starts it there. */
export function CollectionForm({ initial, theatreId = '', submit, onSubmit }: { initial?: Collection; theatreId?: string; submit: string; onSubmit: (f: { title: string; description: string; isPublic: boolean; theatreId: string | null }) => Promise<unknown> }) {
  const { data: me } = useSession(), { data: all } = useQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres(), enabled: !initial });
  const [where, setWhere] = useState(theatreId), mine = all?.filter((t) => t.role) ?? [], theatre = mine.find((t) => t.id === where), shared = initial ? !!initial.theatreId : !!where;
  const [f, setF] = useState({ title: initial?.title ?? '', description: initial?.description ?? '', isPublic: initial?.isPublic ?? true }), [busy, setBusy] = useState(false);
  return <>
    <Field label="Name"><Input accessibilityLabel="Name" autoFocus maxLength={80} placeholder="Things that sound like rain" value={f.title} onChangeText={(title) => setF({ ...f, title })} /></Field>
    <Field label="What ties it together (optional)"><Input accessibilityLabel="What ties it together" rows={2} maxLength={500} value={f.description} onChangeText={(description) => setF({ ...f, description })} /></Field>
    {!initial && mine.length > 0 && <Field label="Who puts it together?"><Select label="Who puts it together?" value={where} options={[['', 'Only me'], ...mine.map((t) => [t.id, `Everyone in ${t.name}`] as const)]} onChange={setWhere} /></Field>}
    {shared ? theatre && <T color={C.deep}>Every member can add works. {theatre.visibility === 'members' ? 'Only members can see it.' : 'Anyone can see it.'}</T> : <Check on={f.isPublic} onChange={(isPublic) => setF({ ...f, isPublic })}>Public. Anyone with the link can see it, and it helps KALA introduce you.</Check>}
    <Button wide busy={busy} label={submit} onPress={async () => { setBusy(true); await onSubmit({ ...f, theatreId: where || null }); setBusy(false); }} />
  </>;
}

export function CollectSheet({ work, onClose }: { work: WorkCard; onClose: () => void }) {
  const { act } = useAct();
  const [creating, setCreating] = useState(false);
  const { data } = useQuery({ queryKey: ['my-collections', work.id], queryFn: () => api.myCollections(work.id) });
  const blank = creating || data?.length === 0;
  return (
    <Sheet title={blank ? 'New collection' : 'Add to a collection'} onClose={onClose}>
      {blank ? <CollectionForm submit="Create and add" onSubmit={async (f) => {
        const id = await act(() => api.createCollection(f, work.id), `Added to ${f.title}.`);
        if (id) { track('collection_create', { source: 'sheet' }); onClose(); }
      }} /> : <>
        <View>{data?.map((c) => (
          <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: !!c.containsWork }} accessibilityLabel={c.title} onPress={() => { if (!c.containsWork) track('collection_add', {}); act(() => api.setInCollection(c.id, work.id, !c.containsWork), c.containsWork ? `Removed from ${c.title}.` : `Added to ${c.title}.`); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
            {c.covers[0] ? <Picture uri={c.covers[0]} style={{ width: 54, height: 54, borderRadius: 6 }} /> : <View style={{ width: 54, height: 54, borderRadius: 6, backgroundColor: C.soft }} />}
            <View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{c.title}</T><T color={C.muted} numberOfLines={1}>{c.theatre ? `With ${c.theatre.name}` : <>{plural(c.count, 'work')}{!c.isPublic && ', private'}</>}</T></View>
            <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.containsWork ? C.main : C.edge, backgroundColor: c.containsWork ? C.main : C.surface }}>{c.containsWork ? <Tick size={18} color={C.night} /> : <Plus size={18} color={C.ink} />}</View>
          </Pressable>))}</View>
        <Button look="soft" wide icon={Plus} label="New collection" onPress={() => setCreating(true)} /><Button wide label="Done" onPress={onClose} />
      </>}
    </Sheet>
  );
}

export function ConnectSheet({ person, source, onClose }: { person: Profile; source: string; onClose: () => void }) {
  const { act } = useAct();
  const [reason, setReason] = useState<ConnectionReason>(CONNECTION_REASONS[0]), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const ok = await act(async () => { await api.requestConnection(person.id, { reason, note }); return true; }, 'Request sent.');
    setBusy(false);
    if (ok) { track('connection_request_sent', { source, has_intro: !!note.trim() }); onClose(); }
  };
  return (
    <Sheet title={`Connect with ${person.displayName}`} onClose={onClose}>
      <View><T w={500}>Why are you reaching out?</T>{CONNECTION_REASONS.map((r) => <Radio key={r} label={r} on={reason === r} onPress={() => setReason(r)} />)}</View>
      <Field label="A short note (optional)" hint={`${300 - note.length} characters left`}><Input accessibilityLabel="A short note" rows={4} maxLength={300} value={note} onChangeText={setNote} placeholder="Say what you noticed in their work." /></Field>
      <Button wide busy={busy} label="Send request" onPress={send} />
    </Sheet>
  );
}

export function ReportSheet({ type, id, what, hint, onClose }: { type: ReportTarget; id: string; what: string; hint?: string; onClose: () => void }) {
  const { act } = useAct();
  const [reason, setReason] = useState<ReportReason | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => {
    if (!reason) return;
    setBusy(true);
    const ok = await act(async () => { await api.report(type, id, { reason, note }); return true; }, 'Thank you. A person will review this.');
    setBusy(false);
    if (ok) { track('report_submit', { reason, target_type: type }); onClose(); }
  };
  return (
    <Sheet title={`Report ${what}`} onClose={onClose}>
      <T color={C.muted}>Reports are private. The person you report isn’t told who sent it.{hint && ` ${hint}`}</T>
      <View>{Object.entries(REPORT_REASONS).map(([k, label]) => <Radio key={k} label={label} on={reason === k} onPress={() => setReason(k as ReportReason)} />)}</View>
      <Field label="Anything that helps us check (optional)"><Input accessibilityLabel="Anything that helps us check" rows={3} maxLength={1000} value={note} onChangeText={setNote} /></Field>
      <Button wide busy={busy} disabled={!reason} label="Send report" onPress={send} />
    </Sheet>
  );
}

export const midnight = (d: Date, days = 0) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + days); return x; };
export const endOf = (d: Date) => { const x = new Date(d); x.setHours(23, 59, 59, 0); return x; };
export function Day({ label, value, onChange }: { label: string; value: Date; onChange: (d: Date) => void }) {
  return (
    <Field label={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.edge, borderRadius: 10 }}>
        <IconButton label={`${label}, a day earlier`} icon={Minus} onPress={() => onChange(midnight(value, -1))} />
        <T w={500} center style={{ flex: 1 }}>{value.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</T>
        <IconButton label={`${label}, a day later`} icon={Plus} onPress={() => onChange(midnight(value, 1))} /><Button look="bare" label="+ week" accessibilityLabel={`${label}, a week later`} onPress={() => onChange(midnight(value, 7))} style={{ paddingHorizontal: 10 }} />
      </View>
    </Field>
  );
}
export function ChallengeForm({ initial, theatre, submit, onSubmit }: { initial?: Challenge; theatre?: { name: string } | null; submit: string; onSubmit: (f: ChallengeFields) => Promise<unknown> }) {
  const [f, setF] = useState({ title: initial?.title ?? '', brief: initial?.brief ?? '', disciplines: initial?.disciplines ?? [] as Discipline[], openToAll: initial?.openToAll ?? false, minutes: initial?.minutes ?? null, needs: initial?.needs ?? '', first: midnight(initial ? new Date(initial.startsAt) : new Date()), last: midnight(initial ? new Date(initial.endsAt) : new Date(), initial ? 0 : 6) });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p })), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); await onSubmit({ title: f.title, brief: f.brief, disciplines: f.disciplines, openToAll: f.openToAll, minutes: f.minutes, needs: f.needs, startsAt: f.first.toISOString(), endsAt: endOf(f.last).toISOString() }); setBusy(false); };
  return <>
    <Field label="Name"><Input accessibilityLabel="Name" maxLength={80} placeholder="Hyderabad through your eyes" value={f.title} onChangeText={(title) => set({ title })} /></Field>
    <Field label="The prompt"><Input accessibilityLabel="The prompt" rows={4} maxLength={1000} value={f.brief} onChangeText={(brief) => set({ brief })} /></Field>
    <Day label="First day" value={f.first} onChange={(first) => set({ first, last: f.last < first ? first : f.last })} />
    <Day label="Last day" value={f.last} onChange={(last) => set({ last: last < f.first ? f.first : last })} />
    <Field label="How long does it take? (optional)"><Select label="How long does it take?" value={f.minutes ? String(f.minutes) : ''} options={[['', 'Don’t say'], ...TIMES.map(([m, label]) => [String(m), label] as const)]} onChange={(m) => set({ minutes: m ? Number(m) : null })} /></Field>
    <Field label="What’s enough? (optional)" hint="The less people need, the easier it is to join in."><Input accessibilityLabel="What’s enough?" maxLength={80} placeholder="A phone camera is enough" value={f.needs} onChangeText={(needs) => set({ needs })} /></Field>
    {theatre && <Check on={f.openToAll} onChange={(openToAll) => set({ openToAll })}>{`Let people outside ${theatre.name} take part, if they can see the theatre`}</Check>}
    <Field label="Art forms, or none to welcome all"><Chips>{DISCIPLINES.map((d) => <Chip key={d} label={d} on={f.disciplines.includes(d)} onPress={() => set({ disciplines: flip(f.disciplines, d) })} />)}</Chips></Field>
    <Button wide busy={busy} label={submit} onPress={save} />
  </>;
}

/** `home` is the theatre a new club belongs to. `club` is for editing one. */
export function TheatreForm({ initial, home, club = !!home, submit, onSubmit }: { initial?: Theatre; home?: Theatre; club?: boolean; submit: string; onSubmit: (f: TheatreFields) => Promise<unknown> }) {
  const [f, setF] = useState<TheatreFields>({ name: initial?.name ?? '', kind: initial?.kind ?? (home ? 'group' : 'university'), about: initial?.about ?? '', city: initial?.city ?? home?.city ?? '', visibility: initial?.visibility ?? home?.visibility ?? 'public', needsInvite: initial?.needsInvite ?? false });
  const set = (p: Partial<TheatreFields>) => setF((x) => ({ ...x, ...p })), [busy, setBusy] = useState(false);
  return <>
    <Field label="Name"><Input accessibilityLabel="Name" maxLength={80} value={f.name} onChangeText={(name) => set({ name })} /></Field>
    {!club && <Field label="What is it?"><Select label="What is it?" value={f.kind} options={Object.entries(THEATRE_KINDS) as [TheatreKind, string][]} onChange={(kind) => set({ kind })} /></Field>}
    <Field label="Who it’s for (optional)"><Input accessibilityLabel="Who it’s for" rows={3} maxLength={1000} value={f.about} onChangeText={(about) => set({ about })} /></Field>
    <Field label="City (optional)"><Input accessibilityLabel="City" maxLength={60} value={f.city} onChangeText={(city) => set({ city })} /></Field>
    {home?.visibility === 'members' ? <T>Only the club’s own members see the work inside, because {home.name} is for members.</T> : <Check on={f.visibility === 'members'} onChange={(on) => set({ visibility: on ? 'members' : 'public' })}>Only members can see the work inside. Its name and description stay public.</Check>}
    {initial?.visibility === 'public' && f.visibility === 'members' && <Notice>{`Work already here becomes members-only too, and stays that way if you open up again.${club ? '' : ' Its clubs close as well, each to its own members.'}`}</Notice>}
    <Check on={f.needsInvite} onChange={(needsInvite) => set({ needsInvite })}>People need an invite link to join</Check>
    <Button wide busy={busy} label={submit} onPress={async () => { setBusy(true); await onSubmit(f); setBusy(false); }} />
  </>;
}

export type WorkDraft = { title: string; description: string; discipline: Discipline | ''; tags: string; noAiTraining: boolean; body: string; meaning: string; wantsFeedback: boolean; ai: AiUse | '' };
export const toFields = ({ body, ai, ...d }: WorkDraft, written: boolean): WorkFields =>
  ({ ...d, ...(ai ? { ai } : {}), discipline: d.discipline as Discipline, tags: d.tags.split(',').map((t) => t.trim()).filter((t) => t.replace('#', '')), ...(written ? { body } : {}) });
type Inputs = { draft: WorkDraft; set: (p: Partial<WorkDraft>) => void };
export const WordsInput = ({ draft, set }: Inputs) => <Field label="Your words"><Input accessibilityLabel="Your words" rows={10} maxLength={10000} placeholder="A poem, a story, a scene, a few lines" value={draft.body} onChangeText={(body) => set({ body })} style={{ fontSize: 19 }} /></Field>;
const Title = ({ draft, set, optional }: Inputs & { optional?: boolean }) => <Field label={optional ? 'Title (optional)' : 'Title'}><Input accessibilityLabel="Title" maxLength={120} value={draft.title} onChangeText={(title) => set({ title })} /></Field>;
const Means = ({ draft, set }: Inputs) => <Field label="What does it mean to you? (optional)" hint="People say what they felt first. Then they read this."><Input accessibilityLabel="What does it mean to you?" rows={2} maxLength={1000} placeholder="A line or two is enough" value={draft.meaning} onChangeText={(meaning) => set({ meaning })} /></Field>;
/** Asked every time, because people who look want to know. */
const Made = ({ draft, set }: Inputs) => <Field label="How was it made?" hint="Shown with your work. Fixing light, colour or sound doesn’t count as AI help."><Chips>{(Object.keys(AI_USES) as AiUse[]).map((k) => <Chip key={k} label={AI_USES[k]} on={draft.ai === k} onPress={() => set({ ai: k })} />)}</Chips></Field>;
/** For a new piece. The title and the meaning can come later. */
export const FirstInputs = (p: Inputs) => <><Title {...p} optional /><Means {...p} /><Made {...p} /></>;
/** Everything that has a sensible answer already. `only` limits the art forms, for a challenge that asks for certain ones. */
export const MoreInputs = ({ draft, set, only }: Inputs & { only?: Discipline[] }) => <>
  <Field label="Art form"><Select label="Art form" value={draft.discipline} options={(only ?? DISCIPLINES).map((d) => [d, d] as const)} onChange={(discipline) => set({ discipline })} /></Field>
  <Field label="The story behind it (optional)"><Input accessibilityLabel="The story behind it" rows={3} maxLength={2000} value={draft.description} onChangeText={(description) => set({ description })} /></Field>
  <Field label="Tags" hint="Separate with commas, up to 10. Tags are how people with the same taste find you."><Input accessibilityLabel="Tags" autoCapitalize="none" value={draft.tags} onChangeText={(tags) => set({ tags })} placeholder="monsoon, street photography" /></Field>
  <Check on={draft.wantsFeedback} onChange={(wantsFeedback) => set({ wantsFeedback })}>I’d welcome suggestions on this one</Check>
  <Check on={draft.noAiTraining} onChange={(noAiTraining) => set({ noAiTraining })}>Mark this work “No AI training”</Check>
</>;
export const WorkInputs = (p: Inputs) => <><Title {...p} /><Means {...p} /><Made {...p} /><MoreInputs {...p} /></>;
