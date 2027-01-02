import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { DISCIPLINES, INTERESTS, NOTIFICATION_KINDS, REPORT_REASONS, STAGE_ROLES, type NotificationKind, type Profile, type Severity, type StageRole } from '@kala/types';
import { LEGAL_TEXT, USAGE_WORDING } from '@kala/business-logic';
import { ago, api, flip, plural, useAct, useScreenQuery, useSession } from '../lib/app';
import { chooseAvatar } from '../lib/media';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { LegalLinks } from './Landing';
import { restartGuide } from '../components/first';
import { YourData } from '../components/account';
import { Complaint, FollowComplaint } from '../components/complaint';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Check, Chip, Chips, Empty, Field, Input, Load, Notice, Page, Picture, Pill, Row, Sheet, Tip, Title } from '../components/ui';

const Part = ({ title, tip, children }: { title: string; tip?: string; children: ReactNode }) => <View style={{ marginTop: 36 }}><View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}><Heading size={21}>{title}</Heading>{!!tip && <Tip title={title}>{tip}</Tip>}</View>{children}</View>;

/** A long list of choices, behind one line that says what's chosen. */
function Fold({ label, chosen, children }: { label: string; chosen: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${chosen}`} onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 70, borderRadius: 20, backgroundColor: C.surface, paddingHorizontal: 16, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}><View style={{ flex: 1 }}><T w={600}>{label}</T><T size={13} color={C.muted} numberOfLines={1}>{chosen}</T></View><ChevronRight size={22} color={C.muted} /></Pressable>
    {open && <Sheet title={label} onClose={() => setOpen(false)}>{children}<Button big wide label="Done" onPress={() => setOpen(false)} /></Sheet>}
  </>;
}

export function Settings() {
  const { data: me } = useSession();
  return <Page>{me && <Form key={me.id} me={me} />}</Page>;
}
function Form({ me }: { me: Profile }) {
  const { act, say } = useAct(), nav = useNav();
  const [f, setF] = useState({ displayName: me.displayName, bio: me.bio, city: me.city, showCity: me.showCity, link: me.link, disciplines: me.disciplines, interests: me.interests, stageRoles: me.stageRoles, showTheatres: me.showTheatres }), set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const [busy, setBusy] = useState(false);
  const { data: blocked } = useScreenQuery({ queryKey: ['blocked', me.id], queryFn: () => api.blocked() });
  const photo = () => act(async () => { const p = await chooseAvatar(); if (p) { await api.setAvatar(p); say('Photo updated.'); } });
  return (
    <>
      <Title>Settings</Title>
      <Row style={{ gap: 14, marginBottom: 22 }}><Avatar person={me} size={80} /><Button look="quiet" label="Change photo" onPress={photo} />{me.avatarUrl && <Button look="bare" label="Remove" onPress={() => act(() => api.setAvatar(null), 'Photo removed.')} />}</Row>
      <View style={{ gap: 18 }}>
        <Field label="Name"><Input accessibilityLabel="Name" maxLength={60} value={f.displayName} onChangeText={(displayName) => set({ displayName })} /></Field>
        <Field label="One line about you"><Input accessibilityLabel="One line about you" rows={2} maxLength={300} value={f.bio} onChangeText={(bio) => set({ bio })} /></Field>
        <Field label="Website or social link"><Input accessibilityLabel="Website or social link" keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="https://" value={f.link} onChangeText={(link) => set({ link })} /></Field>
        <Field label="City"><Input accessibilityLabel="City" maxLength={60} value={f.city} onChangeText={(city) => set({ city })} /></Field>
        <Check on={f.showCity} onChange={(showCity) => set({ showCity })}>Show my city, and suggest people nearby</Check>
        <Check on={f.showTheatres} onChange={(showTheatres) => set({ showTheatres })}>Show my theatres and clubs</Check>
        <Field label="I’m here as"><Chips>{(Object.keys(STAGE_ROLES) as StageRole[]).map((r) => <Chip key={r} label={STAGE_ROLES[r]} on={f.stageRoles.includes(r)} onPress={() => set({ stageRoles: flip(f.stageRoles, r) })} />)}</Chips></Field>
        <Fold label="Art forms" chosen={f.disciplines.join(', ') || 'None yet'}><Chips>{DISCIPLINES.map((d) => <Chip key={d} label={d} on={f.disciplines.includes(d)} onPress={() => set({ disciplines: flip(f.disciplines, d) })} />)}</Chips></Fold>
        <Fold label="What I love" chosen={f.interests.join(', ') || 'None yet'}><Chips>{INTERESTS.map((d) => <Chip key={d} label={d} on={f.interests.includes(d)} onPress={() => set({ interests: flip(f.interests, d) })} />)}</Chips></Fold>
        <Button wide busy={busy} label="Save profile" onPress={async () => { setBusy(true); await act(() => api.updateProfile(f), 'Profile saved.'); setBusy(false); }} />
      </View>
      <View style={{ marginTop: 36 }}><Fold label="Tell me about" chosen={me.mutedNotifications.length ? 'Some things' : 'Everything'}><View>{(Object.keys(NOTIFICATION_KINDS) as NotificationKind[]).filter((k) => k !== 'content_hidden').map((k) => <Check key={k} on={!me.mutedNotifications.includes(k)} onChange={(on) => act(() => api.setNotificationMuted(k, !on))}>{NOTIFICATION_KINDS[k]}</Check>)}</View></Fold></View>
      {!!blocked?.length && <Part title="Blocked people">{blocked.map((p) => <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}><Avatar person={p} /><T w={500} style={{ flex: 1 }}>{p.displayName}</T><Button look="quiet" label="Unblock" onPress={() => act(() => api.setBlocked(p.id, false), `${p.displayName} is unblocked.`)} /></View>)}</Part>}
      {me.isAdmin && <Part title="Moderation"><Button look="quiet" label="See reports" onPress={() => nav.navigate('Moderation')} /></Part>}
      <Part title="First steps"><Button look="quiet" label="Show me the first steps" onPress={() => { restartGuide(me.id); nav.popTo('Start'); }} /></Part>
      <Part title="Decisions" tip="When KALA hides something of yours, the reason is here, and you can ask for another look."><Button look="quiet" label="See decisions about my work" onPress={() => nav.navigate('Decisions')} /></Part>
      <Part title="Your choices about data"><Check on={!!me.countUse} onChange={(on) => act(() => api.setChoice('usage', on, USAGE_WORDING), on ? 'Saved. Thank you.' : 'Saved. KALA has stopped counting.')}>{USAGE_WORDING}</Check></Part>
      <View style={{ marginTop: 32 }}><YourData /></View>
      <View style={{ marginTop: 32 }}><LegalLinks /></View>
    </>
  );
}

const SHADE: Record<Severity, [string, string]> = { critical: [C.terracotta, '#fff'], high: [C.danger, C.night], medium: [C.main, C.night], low: [C.line, C.ink] };
export function Moderation() {
  const { data: me } = useSession(), { act } = useAct(), nav = useNav();
  const q = useScreenQuery({ queryKey: ['reports', me?.id], queryFn: () => api.reports(), enabled: !!me?.isAdmin });
  return (
    <Page>
      <Title tip="The most serious reports come first. Anything past its target time is marked overdue. Appeals, complaints, suspensions and the launch numbers are on the website.">Moderation</Title>
      <Load q={q}>{(rs) => rs.length ? <View style={{ gap: 16 }}>{rs.map((r) => (
        <View key={r.id} style={{ borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, padding: 18, gap: 10 }}>
          <Row><Pill bg={SHADE[r.severity][0]} color={SHADE[r.severity][1]}>{r.severity[0]!.toUpperCase() + r.severity.slice(1)}</Pill>{r.overdue && <T w={700} color={C.danger}>Overdue</T>}<T color={C.muted}>{ago(r.createdAt)}</T></Row>
          <View style={{ flexDirection: 'row', gap: 14 }}>{r.work?.thumbUrl && <Picture uri={r.work.thumbUrl} style={{ width: 84, height: 84, borderRadius: 4 }} blur={r.held} />}<View style={{ flex: 1 }}><T size={18} w={600}>{REPORT_REASONS[r.reason]}</T>
            <T>{r.targetType[0]!.toUpperCase() + r.targetType.slice(1)} by <Go onPress={() => nav.push('Profile', { username: r.owner.username })}>{r.owner.displayName}</Go>: {r.targetType === 'theatre' ? <Go onPress={() => nav.push('Theatre', { id: r.targetId })}>{r.excerpt}</Go> : r.work ? <Go onPress={() => nav.push('Work', { id: r.work!.id })}>{r.excerpt}</Go> : r.excerpt}</T></View></View>
          <T color={C.muted}>{r.reporter.displayName} reported this{!!r.note && `: “${r.note}”`}</T>
          {!!r.wrongReports && <T w={600}>{plural(r.wrongReports, 'urgent report')} by them turned out to be wrong this year.</T>}
          {r.takenBy && <T w={600}>{r.mine ? 'You’re on this.' : `${r.takenBy} is on this.`}</T>}
          {r.held && <Notice>This work is already hidden, until you decide.</Notice>}
          {!!r.strikes && <T w={600}>{plural(r.strikes, 'decision')} against {r.owner.displayName} in the past year{!!r.copyrightStrikes && `, ${r.copyrightStrikes} about copyright`}.</T>}
          <Row>
            {!r.takenBy && <Button look="quiet" label="I’m on it" onPress={() => act(() => api.takeReport(r.id), 'It’s yours. The others can see that you’re on it.')} />}
            {r.targetType !== 'profile' && <Button look="danger" label={{ work: r.held ? 'Keep it hidden' : 'Hide work', theatre: 'Hide theatre', message: 'Remove message', comment: 'Remove comment' }[r.targetType]} onPress={() => act(() => api.resolveReport(r.id, 'hide'), 'Done. Both people are told.')} />}
            <Button look="quiet" label={r.held ? 'Put it back' : 'Keep it up'} onPress={() => act(() => api.resolveReport(r.id, 'dismiss'), 'Closed. The reporter is told.')} />
          </Row>
        </View>))}</View> : <Empty title="All clear">There are no open reports.</Empty>}</Load>
    </Page>
  );
}

export function Legal({ route: { params } }: Props<'Legal'>) {
  const { title, body } = LEGAL_TEXT[params.page as keyof typeof LEGAL_TEXT] ?? LEGAL_TEXT.guidelines;
  return <Page><Title>{title}</Title><Notice>Draft. A lawyer still needs to review this before KALA opens to the public.</Notice><View style={{ gap: 14 }}>{body.map((b) => <View key={b} style={{ flexDirection: 'row', gap: 12 }}><T size={15} color={C.main}>•</T><T size={15} style={{ flex: 1 }}>{b}</T></View>)}</View>{params.page === 'grievance' && <><Part title="Send a complaint"><Complaint /></Part><Part title="See the answer to one"><FollowComplaint /></Part></>}</Page>;
}
