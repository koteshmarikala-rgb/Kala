import { useState, type ReactNode } from 'react';
import { Pressable, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useQuery } from '@tanstack/react-query';
import { DISCIPLINES, INTERESTS, NOTIFICATION_KINDS, REPORT_REASONS, STAGE_ROLES, type NotificationKind, type Profile, type Severity, type StageRole } from '@kala/types';
import { LEGAL_TEXT } from '@kala/business-logic';
import { ago, api, demo, flip, useAct, useScreenQuery, useSession } from '../lib/app';
import { chooseAvatar } from '../lib/media';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { LegalLinks } from './Landing';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Check, Chip, Chips, Confirm, Empty, Field, Input, Load, Notice, Page, Picture, Pill, Row, Sheet, Title } from '../components/ui';

const Part = ({ title, children }: { title: string; children: ReactNode }) => <View style={{ marginTop: 44 }}><Heading size={23} style={{ marginBottom: 12 }}>{title}</Heading>{children}</View>;

export function Settings() {
  const { data: me } = useSession();
  return <Page>{me && <Form key={me.id} me={me} />}</Page>;
}
function Form({ me }: { me: Profile }) {
  const { act, say } = useAct(), nav = useNav();
  const [f, setF] = useState({ displayName: me.displayName, bio: me.bio, city: me.city, showCity: me.showCity, link: me.link, disciplines: me.disciplines, interests: me.interests, stageRoles: me.stageRoles, showTheatres: me.showTheatres }), set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const [copy, setCopy] = useState(''), [deleting, setDeleting] = useState(false), [busy, setBusy] = useState(false);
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
        <Check on={f.showCity} onChange={(showCity) => set({ showCity })}>Show my city on my profile and use it to suggest people nearby</Check>
        <Check on={f.showTheatres} onChange={(showTheatres) => set({ showTheatres })}>Show my theatres and clubs on my profile. Members-only ones are shown only to their members.</Check>
        <Field label="My roles, one or both"><Chips>{(Object.keys(STAGE_ROLES) as StageRole[]).map((r) => <Chip key={r} label={STAGE_ROLES[r]} on={f.stageRoles.includes(r)} onPress={() => set({ stageRoles: flip(f.stageRoles, r) })} />)}</Chips></Field>
        <Field label="Art forms"><Chips>{DISCIPLINES.map((d) => <Chip key={d} label={d} on={f.disciplines.includes(d)} onPress={() => set({ disciplines: flip(f.disciplines, d) })} />)}</Chips></Field>
        <Field label="What I love, at least 5"><Chips>{INTERESTS.map((d) => <Chip key={d} label={d} on={f.interests.includes(d)} onPress={() => set({ interests: flip(f.interests, d) })} />)}</Chips></Field>
        <Button wide busy={busy} label="Save profile" onPress={async () => { setBusy(true); await act(() => api.updateProfile(f), 'Profile saved.'); setBusy(false); }} />
      </View>
      <Part title="Tell me about">{(Object.keys(NOTIFICATION_KINDS) as NotificationKind[]).filter((k) => k !== 'content_hidden').map((k) => <Check key={k} on={!me.mutedNotifications.includes(k)} onChange={(on) => act(() => api.setNotificationMuted(k, !on))}>{NOTIFICATION_KINDS[k]}</Check>)}</Part>
      <Part title="Blocked people">{blocked?.length ? blocked.map((p) => <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}><Avatar person={p} /><T w={500} style={{ flex: 1 }}>{p.displayName}</T><Button look="quiet" label="Unblock" onPress={() => act(() => api.setBlocked(p.id, false), `${p.displayName} is unblocked.`)} /></View>) : <T color={C.muted}>You haven’t blocked anyone.</T>}</Part>
      <Part title="Your data and account"><View style={{ gap: 10 }}>
        <Button look="quiet" label="Get a copy of my data" onPress={async () => { const t = await act(() => api.exportData()); if (t) setCopy(t); }} />
        <Button look="quiet" label="Sign out" onPress={() => act(() => api.signOut(), 'You’re signed out.')} />
        <Button look="bare" color={C.danger} label="Delete my account" onPress={() => setDeleting(true)} />
      </View></Part>
      <View style={{ marginTop: 32 }}><LegalLinks /></View>
      {!!copy && <Sheet title="Your data" onClose={() => setCopy('')}><T size={13} selectable numberOfLines={14}>{copy}</T><Button wide label="Copy all" onPress={async () => { await Clipboard.setStringAsync(copy); say('Copied.'); }} /><Button wide look="quiet" label="Send it somewhere" onPress={() => { Share.share({ message: copy }).catch(() => {}); }} /></Sheet>}
      {deleting && <Confirm title="Delete your account?" action="Delete everything" onClose={() => setDeleting(false)} onYes={() => { setDeleting(false); act(async () => { await api.deleteAccount(); nav.popTo('Start'); }, 'Your account and everything in it is gone.'); }}>Your works, collections, comments and connections will be removed, including from other people’s collections. This can’t be undone.</Confirm>}
    </>
  );
}

const SHADE: Record<Severity, [string, string]> = { critical: [C.danger, '#fff'], high: [C.terracotta, C.ink], medium: [C.marigold, C.ink], low: [C.line, C.ink] };
export function Moderation() {
  const { data: me } = useSession(), { act } = useAct(), nav = useNav();
  const q = useScreenQuery({ queryKey: ['reports', me?.id], queryFn: () => api.reports(), enabled: !!me?.isAdmin });
  return (
    <Page>
      <Title sub="The most serious reports come first. Anything past its target time is marked overdue. The launch numbers are on the website.">Moderation</Title>
      <Load q={q}>{(rs) => rs.length ? <View style={{ gap: 16 }}>{rs.map((r) => (
        <View key={r.id} style={{ borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, padding: 18, gap: 10 }}>
          <Row><Pill bg={SHADE[r.severity][0]} color={SHADE[r.severity][1]}>{r.severity[0]!.toUpperCase() + r.severity.slice(1)}</Pill>{r.overdue && <T w={700} color={C.danger}>Overdue</T>}<T color={C.muted}>{ago(r.createdAt)}</T></Row>
          <View style={{ flexDirection: 'row', gap: 14 }}>{r.work?.thumbUrl && <Picture uri={r.work.thumbUrl} style={{ width: 84, height: 84, borderRadius: 4 }} />}<View style={{ flex: 1 }}><T size={18} w={600}>{REPORT_REASONS[r.reason]}</T>
            <T>{r.targetType[0]!.toUpperCase() + r.targetType.slice(1)} by <Go onPress={() => nav.push('Profile', { username: r.owner.username })}>{r.owner.displayName}</Go>: {r.targetType === 'theatre' ? <Go onPress={() => nav.push('Theatre', { id: r.targetId })}>{r.excerpt}</Go> : r.work ? <Go onPress={() => nav.push('Work', { id: r.work!.id })}>{r.excerpt}</Go> : r.excerpt}</T></View></View>
          <T color={C.muted}>{r.reporter.displayName} reported this{!!r.note && `: “${r.note}”`}</T>
          <Row>{r.targetType !== 'profile' && <Button look="danger" label={{ work: 'Hide work', theatre: 'Hide theatre', message: 'Remove message', comment: 'Remove comment' }[r.targetType]} onPress={() => act(() => api.resolveReport(r.id, 'hide'), 'Hidden. Both people are told.')} />}<Button look="quiet" label="Keep it up" onPress={() => act(() => api.resolveReport(r.id, 'dismiss'), 'Closed. The reporter is told.')} /></Row>
        </View>))}</View> : <Empty title="All clear">There are no open reports.</Empty>}</Load>
    </Page>
  );
}

/** Sample people to be, in the preview only. */
export function Preview() {
  const { data: me } = useSession(), { act } = useAct(), [open, setOpen] = useState(false);
  const { data: people } = useQuery({ queryKey: ['people'], queryFn: () => demo!.people() });
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={{ backgroundColor: C.ink, paddingHorizontal: 16, height: 38, flexDirection: 'row', alignItems: 'center', gap: 12 }}><T size={14} color={C.canvas} numberOfLines={1} style={{ flex: 1 }}>{me?.displayName ? `Preview. You are ${me.displayName}` : 'Preview with sample people'}</T><T size={14} w={500} color={C.canvas} style={{ textDecorationLine: 'underline' }}>Switch person</T></Pressable>
      {open && <Sheet title="Be someone else" onClose={() => setOpen(false)}>
        <View>{people?.map((p) => <Pressable key={p.id} accessibilityRole="button" onPress={() => { setOpen(false); act(() => demo!.actAs(p.id), `You are now ${p.displayName}.`); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}><Avatar person={p} /><View style={{ flex: 1 }}><T w={600}>{p.displayName}</T><T color={C.muted} numberOfLines={1}>{p.isAdmin ? 'Moderator' : p.disciplines.join(', ')}</T></View></Pressable>)}</View>
        <Button look="quiet" wide label="Be a new visitor" onPress={() => { setOpen(false); act(() => api.signOut()); }} />
      </Sheet>}
    </>
  );
}

export function Legal({ route: { params } }: Props<'Legal'>) {
  const { title, body } = LEGAL_TEXT[params.page as keyof typeof LEGAL_TEXT] ?? LEGAL_TEXT.guidelines;
  return <Page><Title>{title}</Title><Notice>Draft. A lawyer still needs to review this before KALA opens to the public.</Notice><View style={{ gap: 14 }}>{body.map((b) => <View key={b} style={{ flexDirection: 'row', gap: 12 }}><T size={17} color={C.green}>•</T><T size={17} style={{ flex: 1 }}>{b}</T></View>)}</View></Page>;
}
