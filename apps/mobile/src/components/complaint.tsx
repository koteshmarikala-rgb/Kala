import { useState } from 'react';
import { View } from 'react-native';
import { COMPLAINT_KINDS, type ComplaintKind, type ComplaintStatus } from '@kala/types';
import { COMPLAINT_HOURS } from '@kala/business-logic';
import { ago, api, useAct } from '../lib/app';
import { C } from '../theme';
import { Heading, T } from './text';
import { Button, Field, Input, Select } from './ui';

const KINDS = Object.entries(COMPLAINT_KINDS) as [ComplaintKind, string][];
const promise = (k: ComplaintKind) => { const h = COMPLAINT_HOURS[k]; return `KALA aims to ${k === 'intimate' ? 'decide' : k === 'order' ? 'act' : 'settle this'} within ${h < 24 ? `${h} hours` : `${h / 24} days`}.${k === 'copyright' ? ' The other person can give their side.' : ''}`; };
const BLANK = { kind: '' as ComplaintKind | '', name: '', email: '', link: '', details: '' };
const email = { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', maxLength: 200 } as const;

/** For anyone, with or without an account. */
export function Complaint() {
  const { act } = useAct(), [sent, setSent] = useState<number | null>(null), [busy, setBusy] = useState(false), [f, setF] = useState(BLANK), set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const send = async () => { setBusy(true); const n = await act(() => api.fileComplaint({ ...f, kind: f.kind as ComplaintKind })); setBusy(false); if (n) setSent(n); };
  if (sent) return <View accessibilityLiveRegion="polite" style={{ borderRadius: 20, backgroundColor: C.main, padding: 18, gap: 8 }}><Heading size={21} color={C.night}>We have your complaint</Heading><T color={C.night}>Its number is <T w={700} color={C.night} selectable>{sent}</T>. Keep it: with your email address, it opens the answer on this page.</T><T color={C.night}>{promise(f.kind as ComplaintKind)}</T><Button look="white" label="Send another" onPress={() => { setSent(null); set({ kind: '', link: '', details: '' }); }} style={{ alignSelf: 'flex-start', marginTop: 4 }} /></View>;
  return (
    <View style={{ gap: 18 }}>
      <Field label="What is it about?" hint={f.kind ? promise(f.kind) : undefined}><Select label="What is it about?" value={f.kind} options={KINDS} onChange={(kind) => set({ kind })} /></Field>
      <Field label="What happened?" hint="Don’t describe more than we need to find it."><Input accessibilityLabel="What happened?" rows={5} maxLength={4000} value={f.details} onChangeText={(details) => set({ details })} /></Field>
      <Field label="Link to it on KALA (optional)"><Input accessibilityLabel="Link to it on KALA" keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={500} placeholder="https://" value={f.link} onChangeText={(link) => set({ link })} /></Field>
      <Field label="Your name"><Input accessibilityLabel="Your name" autoComplete="name" maxLength={100} value={f.name} onChangeText={(name) => set({ name })} /></Field>
      <Field label="Your email" hint="Only KALA moderators see it."><Input accessibilityLabel="Your email" {...email} value={f.email} onChangeText={(x) => set({ email: x })} /></Field>
      <Button wide busy={busy} disabled={!f.kind || !f.details.trim() || !f.name.trim() || !f.email.trim()} label="Send complaint" onPress={send} />
    </View>
  );
}
export function FollowComplaint() {
  const { act } = useAct(), [number, setNumber] = useState(''), [address, setAddress] = useState(''), [found, setFound] = useState<ComplaintStatus | null>(null), [busy, setBusy] = useState(false);
  return (
    <View style={{ gap: 18 }}>
      <Field label="Complaint number"><Input accessibilityLabel="Complaint number" keyboardType="number-pad" maxLength={10} value={number} onChangeText={(v) => setNumber(v.replace(/\D/g, ''))} /></Field>
      <Field label="The email you gave"><Input accessibilityLabel="The email you gave" {...email} value={address} onChangeText={setAddress} /></Field>
      <Button wide look="quiet" busy={busy} disabled={!number || !address.trim()} label="See the answer" onPress={async () => { setBusy(true); setFound(await act(() => api.complaintStatus(Number(number), address.trim())) ?? null); setBusy(false); }} />
      {found && <View accessibilityLiveRegion="polite" style={{ borderRadius: 20, backgroundColor: C.soft, padding: 18, gap: 6 }}><T w={600}>{found.answeredAt ? 'KALA’s answer' : 'A moderator is looking at it'}</T>{!!found.answer && <T>{found.answer}</T>}<T color={C.muted}>You wrote {ago(found.createdAt)}.</T></View>}
    </View>
  );
}
