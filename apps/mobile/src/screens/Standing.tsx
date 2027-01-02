import { useState } from 'react';
import { View } from 'react-native';
import { REPORT_REASONS, type Decision } from '@kala/types';
import { ago, api, useAct, useScreenQuery, useSession } from '../lib/app';
import { C } from '../theme';
import { LegalLinks } from './Landing';
import { YourData } from '../components/account';
import { Heading, T } from '../components/text';
import { Button, Empty, Field, Input, Load, Page, Row, Title } from '../components/ui';

const date = (at: string) => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const WHAT = { work: 'Your work', comment: 'Your comment', message: 'A message you sent', theatre: 'Your theatre', profile: 'Your account' } as const;
const titled = (d: Decision) => (d.action === 'restrict' ? 'You were stopped from posting' : d.targetType === 'profile' ? (d.action === 'suspend' ? 'Your account was suspended' : 'Your account was suspended for good') : `${WHAT[d.targetType]}${d.subject ? ` “${d.subject}”` : ''} was ${d.targetType === 'work' || d.targetType === 'theatre' ? 'hidden' : 'removed'}`);
const useStanding = () => { const { data: me } = useSession(); return useScreenQuery({ queryKey: ['standing', me?.id], queryFn: () => api.standing() }); };

/** One decision, and the one reply it allows. */
function Card({ d }: { d: Decision }) {
  const { act } = useAct(), [open, setOpen] = useState(false), [words, setWords] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => { setBusy(true); if (await act(async () => { await api.appeal(d.id, words); return true; }, 'Sent. A moderator will look again.')) setOpen(false); setBusy(false); };
  return (
    <View style={{ borderRadius: 20, backgroundColor: C.surface, padding: 18, gap: 10 }}>
      <View><Heading size={21} style={{ lineHeight: 27 }}>{titled(d)}</Heading><T color={C.muted}>{REPORT_REASONS[d.reason]}, {ago(d.createdAt)}</T></View>
      {d.appeal ? <View style={{ borderLeftWidth: 3, borderColor: C.main, paddingLeft: 14, gap: 10 }}>
        <T><T w={600}>You wrote: </T>{d.appeal.statement}</T>
        {d.appeal.decidedAt ? <T><T w={600}>{d.appeal.restored ? 'KALA changed its decision: ' : 'KALA kept its decision: '}</T>{d.appeal.answer}</T> : <T color={C.muted}>A moderator is looking again. The answer will be here.</T>}
      </View> : open ? <>
        <Field label="Why do you see it differently?" hint="You can reply once, so include everything that matters."><Input accessibilityLabel="Why do you see it differently?" autoFocus rows={5} maxLength={2000} value={words} onChangeText={setWords} /></Field>
        <Row><Button busy={busy} disabled={!words.trim()} label="Send" onPress={send} /><Button look="bare" label="Cancel" onPress={() => setOpen(false)} /></Row>
      </> : <Button look="quiet" label="Ask for another look" onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start' }} />}
    </View>
  );
}
const Why = ({ title, note }: { title: string; note: string }) => <View style={{ borderRadius: 20, backgroundColor: C.main, padding: 18, gap: 4 }}><T size={18} w={700} color={C.night}>{title}</T><T color={C.night}>{note}</T></View>;

/** What KALA hid or removed of the member's, and why. */
export function Decisions() {
  return <Page><Title sub="What KALA hid or removed of yours in the past 180 days, and why.">Decisions</Title><Load q={useStanding()}>{(s) => <View style={{ gap: 14 }}>
    {s.suspension?.scope === 'posting' && <Why title={s.suspension.until ? `You can’t post until ${date(s.suspension.until)}` : 'You can’t post'} note={s.suspension.note} />}
    {s.decisions.length ? s.decisions.map((d) => <Card key={d.id} d={d} />) : <Empty title="Nothing here">KALA hasn’t hidden anything of yours.</Empty>}
  </View>}</Load></Page>;
}

/** All that a suspended person can do here: read why, reply, take their data, or leave. */
export function Suspended() {
  return <Page><Load q={useStanding()}>{(s) => <>
    <Title sub={s.suspension ? (s.suspension.until ? `Until ${date(s.suspension.until)}. Until then, nobody else can see your profile or your work.` : 'For good. Nobody else can see your profile or your work.') : undefined}>Your account is suspended</Title>
    <View style={{ gap: 14 }}>{s.suspension && <Why title={REPORT_REASONS[s.suspension.reason]} note={s.suspension.note} />}{s.decisions.map((d) => <Card key={d.id} d={d} />)}</View>
  </>}</Load><View style={{ marginTop: 34 }}><YourData /></View><View style={{ marginTop: 32 }}><LegalLinks /></View></Page>;
}
