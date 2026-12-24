import { useState } from 'react';
import { View } from 'react-native';
import { Brush, Flag, Layers, Lock, Pencil, Share2, Trash2 } from 'lucide-react-native';
import type { CommentView, WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, plural, useAct, useGate, useScreenQuery, useSession, useShare } from '../lib/app';
import { useNav, type Props } from '../lib/nav';
import { C, hang } from '../theme';
import { Banner, CollectionList, Cover, LikeButton, Picked, Wall, WorkLink } from '../components/cards';
import { CollectSheet, ReportSheet, toFields, WordsInput, WorkInputs, type WorkDraft } from '../components/dialogs';
import { Sound, Video } from '../components/players';
import { Go, Heading, T } from '../components/text';
import { Avatar, Button, Check, Confirm, Founding, IconButton, Input, Load, Notice, Page, Picture, Row, Section, Sheet } from '../components/ui';

export function Work({ route: { params } }: Props<'Work'>) {
  const { data: me } = useSession(), q = useScreenQuery({ queryKey: ['work', params.id, me?.id], queryFn: () => api.work(params.id) });
  return <Page><Load q={q}>{(w) => <Detail w={w} fresh={params.collect} />}</Load></Page>;
}

function Detail({ w, fresh }: { w: WorkDetail; fresh?: boolean }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), nav = useNav(), share = useShare();
  const [open, setOpen] = useState<'collect' | 'report' | 'edit' | 'delete' | null>(fresh ? 'collect' : null);
  const close = () => setOpen(null), mine = w.ownerId === me?.id, owner = () => nav.push('Profile', { username: w.owner.username });
  const interpret = () => gate(() => nav.push('Share', { interpret: w.id }));
  return (
    <>
      {w.hidden && <Notice>Moderators have hidden this work. Only its artist and KALA moderators can see it.</Notice>}
      {w.mediaKind === 'video' ? <Video uri={w.mediaUrl!} poster={w.thumbUrl} width={w.width} height={w.height} title={w.title} onPlay={() => track('video_play', { discipline: w.discipline })} />
        : w.mediaKind === 'image' ? <Picture uri={w.mediaUrl!} label={w.title} fit="contain" style={{ width: '100%', aspectRatio: Math.max(0.5, w.width / w.height || 1), borderRadius: 4 }} />
          : w.mediaKind === 'text' ? <View style={[hang, { backgroundColor: C.surface, borderRadius: 4, paddingHorizontal: 24, paddingVertical: 36 }]}><T selectable size={19} style={{ lineHeight: 31 }}>{w.body}</T></View>
            : <View style={[hang, { borderRadius: 4, overflow: 'hidden', backgroundColor: C.surface }]}><View style={{ aspectRatio: 1.3 }}><Cover work={w} /></View><Sound uri={w.mediaUrl!} title={w.title} /></View>}
      <Heading size={32} style={{ marginTop: 22 }}>{w.title}</Heading>
      <Row style={{ marginTop: 14, gap: 12 }}><Avatar person={w.owner} size={46} /><View style={{ flexShrink: 1 }}><T accessibilityRole="link" w={600} onPress={owner}>{w.owner.displayName}</T>{!!w.owner.city && <T color={C.muted}>{w.owner.city}</T>}</View>{w.owner.isFounding && <Founding />}</Row>
      <Row style={{ marginVertical: 18, gap: 6 }}>
        <Button icon={Layers} label={w.collected ? 'Collected' : 'Collect'} onPress={() => gate(() => setOpen('collect'))} />
        {!mine && <Button look="soft" icon={Brush} label="Interpret" onPress={interpret} />}
        <LikeButton work={w} />
        {!w.hidden && <IconButton label="Share work" icon={Share2} onPress={() => share('work', `/w/${w.id}`, w.title)} />}
        {mine ? <><IconButton label="Edit work" icon={Pencil} onPress={() => setOpen('edit')} /><IconButton label="Delete work" icon={Trash2} onPress={() => setOpen('delete')} /></> : <IconButton label="Report work" icon={Flag} onPress={() => gate(() => setOpen('report'))} />}
      </Row>
      {w.original && <View style={{ marginBottom: 18 }}><WorkLink work={w.original} over="Interprets" under={w.original.owner.displayName} /></View>}
      {w.picked && <View style={{ marginBottom: 8 }}><Picked work={w} /></View>}
      {(w.theatre || w.membersOnly) && <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>{w.membersOnly && <View style={{ marginTop: 4 }}><Lock size={15} color={C.ink} /></View>}<T style={{ flex: 1 }}>{w.theatre ? <>{w.membersOnly ? 'Only for members of ' : 'On stage at '}<Go onPress={() => nav.push('Theatre', { id: w.theatre!.id })}>{w.theatre.name}</Go></> : 'Its theatre has closed, so only you can see this'}</T></View>}
      {w.challenge && <T style={{ marginBottom: 8 }}>Made for <Go onPress={() => nav.push('Challenge', { id: w.challenge!.id })}>{w.challenge.title}</Go></T>}
      {!!w.description && <T size={17} selectable>{w.description}</T>}
      <T color={C.muted} style={{ marginTop: 12 }}>{w.discipline}, shared {ago(w.createdAt)}{w.noAiTraining && '. No AI training.'}</T>
      {w.tags.length > 0 && <Row style={{ columnGap: 16, rowGap: 0 }}>{w.tags.map((t) => <T key={t} accessibilityRole="link" color={C.green} onPress={() => (me?.onboarded ? nav.navigate('Start', { screen: 'Discover', params: { tab: 'works', q: `#${t}` } }) : nav.navigate('SignIn'))} style={{ paddingVertical: 8 }}>#{t}</T>)}</Row>}
      <Comments w={w} />
      <View style={{ marginTop: 40 }}>
        {w.interpretations.length > 0 ? <Section title={plural(w.interpretations.length, 'interpretation')} show={1}><Wall works={w.interpretations} below={mine ? (x) => <T accessibilityRole="button" size={15} color={C.muted} onPress={() => act(() => api.unlinkInterpretation(x.id), 'It’s no longer linked to your work.')} style={{ paddingVertical: 8, textDecorationLine: 'underline' }}>Unlink from my work</T> : undefined} /></Section>
          : !mine && !w.hidden && <Banner text="Does this make you want to make something? Answer it with a picture, a sound or a few lines, and the two stay linked." action="Interpret this" onPress={interpret} />}
        <Section title="Collected in" show={w.inCollections.length}><CollectionList cs={w.inCollections} /></Section>
        <Section title={`More from ${w.owner.displayName}`} show={w.moreByOwner.length}><Wall works={w.moreByOwner} /></Section>
      </View>
      {open === 'collect' && <CollectSheet work={w} onClose={close} />}
      {open === 'report' && <ReportSheet type="work" id={w.id} what="this work" onClose={close} />}
      {open === 'edit' && <EditWork w={w} onClose={close} />}
      {open === 'delete' && <Confirm title="Delete this work?" action="Delete" onClose={close} onYes={() => { close(); act(async () => { await api.deleteWork(w.id); nav.goBack(); }, 'Deleted.'); }}>It will disappear from KALA and from every collection it’s in. Interpretations of it stay, without the link. This can’t be undone.</Confirm>}
    </>
  );
}

function EditWork({ w, onClose }: { w: WorkDetail; onClose: () => void }) {
  const { act } = useAct(), [busy, setBusy] = useState(false), [membersOnly, setMembersOnly] = useState(w.membersOnly);
  const [draft, setDraft] = useState<WorkDraft>({ title: w.title, description: w.description, discipline: w.discipline, tags: w.tags.join(', '), noAiTraining: w.noAiTraining, body: w.body }), set = (p: Partial<WorkDraft>) => setDraft((d) => ({ ...d, ...p }));
  const { data: theatres } = useScreenQuery({ queryKey: ['theatres', 'edit'], queryFn: () => api.theatres(), enabled: w.membersOnly || !!w.theatreId });
  // In a members-only theatre there's no choice to make.
  const canChoose = (w.membersOnly || !!w.theatreId) && theatres && theatres.find((t) => t.id === w.theatreId)?.visibility !== 'members', written = w.mediaKind === 'text';
  const save = async () => {
    setBusy(true);
    const ok = await act(async () => { await api.updateWork(w.id, { ...toFields(draft, written), ...(canChoose ? { membersOnly } : {}) }); return true; }, 'Saved.');
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Sheet title="Edit work" onClose={onClose}>
      {written && <WordsInput draft={draft} set={set} />}<WorkInputs draft={draft} set={set} />
      {canChoose && <Check on={membersOnly} onChange={setMembersOnly}>{w.theatre ? `Only members of ${w.theatre.name} can see this` : 'Keep this visible to me alone'}</Check>}
      <Button wide busy={busy} label="Save changes" onPress={save} />
    </Sheet>
  );
}

function CommentBox({ workId, parentId, onDone }: { workId: string; parentId?: string; onDone?: () => void }) {
  const [body, setBody] = useState(''), [busy, setBusy] = useState(false), { act } = useAct(), gate = useGate();
  const send = () => gate(async () => {
    setBusy(true);
    const ok = await act(async () => { await api.addComment(workId, body, parentId); return true; });
    setBusy(false);
    if (ok) { track('comment', { is_reply: !!parentId }); setBody(''); onDone?.(); }
  });
  return (
    <View style={{ marginVertical: 12, gap: 8 }}>
      <Input accessibilityLabel={parentId ? 'Write a reply' : 'Write a comment'} rows={2} maxLength={1000} autoFocus={!!parentId} placeholder={parentId ? 'Write a reply' : 'What do you see in it?'} value={body} onChangeText={setBody} />
      {(!!body || parentId) && <Row style={{ justifyContent: 'flex-end' }}>{onDone && <Button look="bare" label="Cancel" onPress={onDone} />}<Button busy={busy} disabled={!body.trim()} label={parentId ? 'Reply' : 'Comment'} onPress={send} /></Row>}
    </View>
  );
}
const Comments = ({ w }: { w: WorkDetail }) => (
  <View style={{ marginTop: 28, borderTopWidth: 1, borderColor: C.line, paddingTop: 22 }}>
    <Heading size={21}>{w.commentCount ? plural(w.commentCount, 'comment') : 'Comments'}</Heading><CommentBox workId={w.id} />
    {!w.commentCount && <T color={C.muted}>No comments yet, be the first.</T>}{w.comments.map((c) => <One key={c.id} c={c} w={w} />)}
  </View>
);
function One({ c, w }: { c: CommentView; w: WorkDetail }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), nav = useNav();
  const [open, setOpen] = useState<'reply' | 'report' | null>(null);
  const link = (label: string, onPress: () => void) => <T accessibilityRole="button" size={15} color={C.muted} onPress={onPress} style={{ paddingVertical: 10, paddingRight: 18 }}>{label}</T>;
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
      <Avatar person={c.author} size={36} />
      <View style={{ flex: 1 }}>
        <T><T w={600} onPress={() => nav.push('Profile', { username: c.author.username })}>{c.author.displayName}</T> <T size={15} color={C.muted}>{ago(c.createdAt)}</T></T>
        <T selectable>{c.body}</T>
        <View style={{ flexDirection: 'row' }}>
          {!c.parentId && link('Reply', () => gate(() => setOpen('reply')))}
          {(c.authorId === me?.id || w.ownerId === me?.id) && link('Delete', () => { act(() => api.deleteComment(c.id), 'Comment deleted.'); })}
          {c.authorId !== me?.id && link('Report', () => gate(() => setOpen('report')))}
        </View>
        {open === 'reply' && <CommentBox workId={w.id} parentId={c.id} onDone={() => setOpen(null)} />}
        {open === 'report' && <ReportSheet type="comment" id={c.id} what="this comment" onClose={() => setOpen(null)} />}
        {c.replies.map((r) => <One key={r.id} c={r} w={w} />)}
      </View>
    </View>
  );
}
