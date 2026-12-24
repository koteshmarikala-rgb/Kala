import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Camera, Images, Music, PenLine } from 'lucide-react-native';
import type { ChallengeDetail, WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, messageOf, timing, useAct, useScreenQuery, useSession } from '../lib/app';
import { choose, type Prepared, type Source } from '../lib/media';
import { useNav, type Props } from '../lib/nav';
import { C } from '../theme';
import { WorkLink } from '../components/cards';
import { toFields, WordsInput, WorkInputs, type WorkDraft } from '../components/dialogs';
import { Sound, Video } from '../components/players';
import { T } from '../components/text';
import { Button, Check, Empty, Field, Load, Page, Picture, Row, Select, Title, type Icon } from '../components/ui';

/** The Create tab, and the same form opened from a challenge, a work or a theatre. */
export const Share = ({ route }: Partial<Props<'Share'>>) => {
  const p = route?.params ?? {};
  return <Page>{p.challenge ? <Enter id={p.challenge} /> : p.interpret ? <Interpret id={p.interpret} /> : <><Title>What would you like to share?</Title><Form theatreId={p.theatre} /></>}</Page>;
};
function Enter({ id }: { id: string }) {
  const { data: me } = useSession(), nav = useNav(), q = useScreenQuery({ queryKey: ['challenge', id, me?.id], queryFn: () => api.challenge(id) });
  return <Load q={q}>{(c) => !c.canEnter && c.theatre ? <Empty title={`This one is for members of ${c.theatre.name}`} action={<Button look="quiet" label="See the theatre" onPress={() => nav.push('Theatre', { id: c.theatre!.id })} />} />
    : c.state !== 'open' ? <Empty title="This challenge isn’t open" action={<Button look="quiet" label="See all challenges" onPress={() => nav.navigate('Challenges')} />} />
      : <><Title sub={c.brief}>{c.title}</Title><T color={C.muted} style={{ marginBottom: 20 }}>{timing(c)}.{c.disciplines.length > 0 && ` For ${c.disciplines.join(', ').toLowerCase()}.`}</T><Form challenge={c} /></>}</Load>;
}
function Interpret({ id }: { id: string }) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['work', id, me?.id], queryFn: () => api.work(id) });
  return <Load q={q}>{(w) => w.ownerId === me?.id ? <Empty title="This one is yours">Interpretations are for other people’s work.</Empty> : <>
    <Title sub="Make something of your own that answers it, in any form you like. Even a few lines count.">{`Interpret “${w.title}”`}</Title>
    <View style={{ marginBottom: 24 }}><WorkLink work={w} under={`${w.owner.displayName} is credited on your work, and told about it.`} /></View>
    <Form original={w} theatreId={w.membersOnly ? w.theatreId ?? undefined : undefined} />
  </>}</Load>;
}

const SOURCES = [['library', 'Photo or video', Images, '#e5432d'], ['camera', 'Take a photo', Camera, '#231b52'], ['audio', 'Audio file', Music, '#c98a08']] as const;
const Kind = ({ label, icon: I, back, onPress }: { label: string; icon: Icon; back: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 16, backgroundColor: C.surface, padding: 14, opacity: pressed ? 0.6 : 1 })}><View style={{ width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: back }}><I size={27} color="#fff" /></View><T size={19} w={600} style={{ flex: 1 }}>{label}</T></Pressable>
);

/** An answer to a members-only work starts out in the same theatre. */
function Form({ challenge, original, theatreId = '' }: { challenge?: ChallengeDetail; original?: WorkDetail; theatreId?: string }) {
  const only = challenge?.disciplines.length ? challenge.disciplines : undefined;
  const blank: WorkDraft = { title: '', description: '', discipline: only?.length === 1 ? only[0]! : '', tags: '', noAiTraining: true, body: '' };
  const [draft, setDraft] = useState(blank), set = (p: Partial<WorkDraft>) => setDraft((d) => ({ ...d, ...p }));
  const [media, setMedia] = useState<Prepared | null>(null), [written, setWritten] = useState(false);
  const [own, setOwn] = useState(false), [busy, setBusy] = useState<'file' | 'publish' | null>(null), [error, setError] = useState('');
  const [where, setWhere] = useState(theatreId), [membersOnly, setMembersOnly] = useState(!!original?.membersOnly);
  const { act } = useAct(), nav = useNav(), { data: me } = useSession();
  const { data: all } = useScreenQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const mine = all?.filter((t) => t.role) ?? [], theatre = mine.find((t) => t.id === where);
  const pick = async (from: Source) => {
    setBusy('file'); setError('');
    try { const p = await choose(from); if (p) setMedia(p); } catch (e) { setError(messageOf(e)); }
    setBusy(null);
  };
  const write = (on: boolean) => {
    setWritten(on); setError('');
    if (on && !draft.discipline && (!only || only.includes('Literature and poetry'))) set({ discipline: 'Literature and poetry' });
  };
  const publish = async () => {
    if (!written && !media) return setError('Choose a file first.');
    if (written && !draft.body.trim()) return setError('Write something first.');
    setError('');
    const { file, thumb, width, height, seconds, kind } = written || !media ? { file: null, thumb: null, width: 800, height: 800, seconds: undefined, kind: 'text' } : media;
    const fields = toFields(draft, written);
    setBusy('publish');
    const id = await act(() => api.createWork({ ...fields, ownershipConfirmed: own as true, challengeId: challenge?.id, interpretsId: original?.id, theatreId: challenge ? null : theatre?.id, membersOnly: !!theatre && membersOnly, file, thumb, width, height, seconds }),
      challenge ? 'You’re in. Now see what everyone else made.' : original ? `Your interpretation is up. ${original.owner.displayName} is told.` : 'Your work is up.');
    setBusy(null);
    if (!id) return; // The form stays filled, so trying again is one tap.
    track('work_upload', { media_kind: kind, discipline: fields.discipline, tags_count: fields.tags.length });
    if (challenge) track('challenge_enter', { media_kind: kind });
    if (original) track('interpretation_create', { media_kind: kind });
    setDraft(blank); setMedia(null); setWritten(false); setOwn(false); // The Create tab stays open behind the new work.
    if (challenge) nav.popTo('Challenge', { id: challenge.id });
    else if (nav.getState()?.routes.at(-1)?.name === 'Share') nav.replace('Work', { id, collect: !original });
    else nav.navigate('Work', { id, collect: !original });
  };
  return (
    <View style={{ gap: 20 }}>
      {!written && !media ? <View style={{ gap: 12 }}>
        {busy === 'file' ? <Button busy look="soft" wide label="Getting it ready" /> : <>{SOURCES.map(([from, label, icon, back]) => <Kind key={from} label={label} icon={icon} back={back} onPress={() => pick(from)} />)}<Kind label="Write something" icon={PenLine} back="#0b7f7a" onPress={() => write(true)} /></>}
        <T size={14} color={C.muted}>Images up to 15 MB, audio up to 20 MB, video up to 60 seconds and 50 MB</T>
        {!!error && <T accessibilityRole="alert" color={C.danger}>{error}</T>}
      </View> : <>
      {written ? <WordsInput draft={draft} set={set} /> : media && <>
        {media.kind === 'image' && <Picture uri={media.uri} label="Preview of your work" fit="contain" style={{ width: '100%', aspectRatio: Math.max(0.7, media.width / media.height) }} />}
        {media.kind === 'video' && <Video key={media.uri} uri={media.uri} poster={null} width={media.width} height={media.height} title="your video" />}
        {media.kind === 'audio' && <><T w={600} numberOfLines={1}>{media.name}</T><Sound key={media.uri} uri={media.uri} title="your audio" /></>}
      </>}
      <Button look="quiet" wide label="Choose something else" onPress={() => { setMedia(null); write(false); }} />
      <WorkInputs draft={draft} set={set} only={only} />
      {challenge ? challenge.theatre && <T color={C.muted}>Shown in {challenge.theatre.name}, to {all?.find((t) => t.id === challenge.theatreId)?.visibility === 'members' ? 'its members only' : 'everyone'}.</T> : mine.length > 0 && <View>
        <Field label="Where should it be shown?" hint={theatre?.visibility === 'members' ? 'Only members of this theatre will see it.' : theatre ? undefined : 'Shown on your profile and across KALA.'}><Select label="Where should it be shown?" value={theatre?.id ?? ''} options={[['', 'All of KALA'], ...mine.map((t) => [t.id, t.name] as const)]} onChange={(v) => { setWhere(v); setMembersOnly(false); }} /></Field>
        {theatre?.visibility === 'public' && <Check on={membersOnly} onChange={setMembersOnly}>{`Only members of ${theatre.name} can see this`}</Check>}
      </View>}
      <Check on={own} onChange={setOwn}>I made this work, or I have the right to share it.</Check>
      {!!error && <T accessibilityRole="alert" color={C.danger}>{error}</T>}
      <Row><Button wide style={{ flex: 1 }} busy={busy === 'publish'} disabled={busy === 'file'} label={busy === 'publish' ? 'Sharing' : 'Publish'} onPress={publish} /></Row>
      </>}
    </View>
  );
}
