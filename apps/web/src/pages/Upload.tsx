import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import type { ChallengeDetail, TheatreCard, WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { api, messageOf, plural, timing, useAct, useSession } from '../lib/api';
import { useAhead } from '../lib/ahead';
import { prepare, type Prepared } from '../lib/media';
import { toFields, useWorkDraft, WordsInput, WorkInputs } from '../components/WorkForm';
import { usePlace } from '../components/PlacePick';
import { Cover } from '../components/cards';
import { Button, ButtonLink, Check, Chip, Empty, Field, Load, Page, Tip, Title } from '../components/ui';

const LIMITS = 'Pictures can be up to 15 MB, sound up to 20 MB, and video up to 60 seconds and 50 MB.';

export function Upload() {
  const { id } = useParams();
  return <Page><Title tip={LIMITS}>Share a work</Title><Form key={id} theatreId={id} /></Page>;
}

export function EnterChallenge() {
  const { id = '' } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['challenge', id, me?.id], queryFn: () => api.challenge(id) });
  return <Page><Load q={q}>{(c) => !c.canEnter && c.theatre ? <Empty title={`This one is for members of ${c.theatre.name}`}><ButtonLink to={`/theatres/${c.theatre.id}`} look="quiet" className="mt-3">See the theatre</ButtonLink></Empty>
    : c.state !== 'open' ? <Empty title="This challenge isn’t open"><ButtonLink to="/challenges" look="quiet" className="mt-3">See all challenges</ButtonLink></Empty> : <>
    <Title sub={c.brief}>{c.title}</Title>
    <p className="-mt-4 mb-7 text-muted">{timing(c)}.{c.disciplines.length > 0 && ` For ${c.disciplines.join(', ').toLowerCase()}.`}</p>
    <Form challenge={c} />
  </>}</Load></Page>;
}

export function Interpret() {
  const { id = '' } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['work', id, me?.id], queryFn: () => api.work(id) });
  return <Page><Load q={q}>{(w) => w.ownerId === me?.id ? <Empty title="This one is yours" /> : <>
    <Title tip={`Make something of your own that answers it, in any form you like. Even a few lines count. ${LIMITS}`}>Interpret “{w.title}”</Title>
    <Link to={`/w/${w.id}`} className="mb-8 flex max-w-xl items-center gap-4 rounded-2xl bg-green-soft p-3">
      <span className="block size-24 shrink-0 overflow-hidden rounded-[4px] [&>*]:h-full [&>*]:object-cover"><Cover work={w} mini /></span>
      <span className="min-w-0"><span className="block truncate font-semibold">{w.title}</span><span className="block text-green-deep">{w.owner.displayName} is credited on your work, and told about it.</span></span>
    </Link>
    <Form original={w} theatreId={w.membersOnly ? w.theatreId ?? undefined : undefined} />
  </>}</Load></Page>;
}

const theatreAudience = (t?: TheatreCard) => (t?.visibility === 'members' ? 'its members only' : 'everyone');

/** An answer to a members-only work starts out in the same theatre. */
function Form({ challenge, original, theatreId = '' }: { challenge?: ChallengeDetail; original?: WorkDetail; theatreId?: string }) {
  const only = challenge?.disciplines.length ? challenge.disciplines : undefined;
  const { draft, set } = useWorkDraft({ title: '', description: '', discipline: only?.length === 1 ? only[0]! : '', tags: '', noAiTraining: true, ai: 'none', body: '', meaning: '', wantsFeedback: false });
  const [media, setMedia] = useState<Prepared | null>(null), [written, setWritten] = useState(false);
  const [own, setOwn] = useState(false), [busy, setBusy] = useState<'' | 'preparing' | 'sharing'>(''), [part, setPart] = useState(0), [error, setError] = useState(''), [over, setOver] = useState(false);
  const [where, setWhere] = useState(theatreId), [membersOnly, setMembersOnly] = useState(!!original?.membersOnly);
  const ahead = useAhead();
  const { act } = useAct(), navigate = useNavigate(), { data: me } = useSession();
  const { data: all } = useQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  // A conversation can lead straight here, as ?with=their-username.
  const [params] = useSearchParams(), [withIds, setWithIds] = useState<string[] | null>(null);
  const { data: known } = useQuery({ queryKey: ['connections', me?.id], queryFn: () => api.connections() });
  const friends = known?.connected.map((c) => c.person) ?? [], chosen = withIds ?? friends.filter((p) => p.username === params.get('with')).map((p) => p.id);
  const mine = all?.filter((t) => t.role) ?? [], theatre = mine.find((t) => t.id === where);
  const place = usePlace(challenge ? challenge.theatreId : theatre?.id);
  const choose = async (file?: File) => {
    if (!file) return;
    setBusy('preparing'); setError(''); setPart(0);
    try { const p = await prepare(file, setPart); if (media) URL.revokeObjectURL(media.previewUrl); setMedia(p); ahead.choose(p); } catch (e) { setError(messageOf(e)); }
    setBusy(''); setPart(0);
  };
  const write = (on: boolean) => {
    setWritten(on); setError('');
    if (on && !draft.discipline && (!only || only.includes('Literature and poetry'))) set({ discipline: 'Literature and poetry' });
  };
  const publish = async () => {
    if (!written && !media) return setError('Choose a file first.');
    if (written && !draft.body.trim()) return setError('Write something first.');
    const { previewUrl: _p, kind, ...m } = written || !media ? { previewUrl: '', kind: 'text', file: null, thumb: null, width: 800, height: 800 } : media;
    // A name can come later, so sharing never stops at an empty box.
    const title = draft.title.trim() || (written ? draft.body.trim().split('\n')[0]!.slice(0, 60) : '') || 'Untitled';
    const fields = toFields({ ...draft, title }, written);
    setBusy('sharing');
    const sending = !written && media ? ahead.file(media) : null;
    const id = await act(async () => api.createWork({ ...fields, sent: await sending, placeId: await place.resolve(), ownershipConfirmed: own as true, challengeId: challenge?.id, interpretsId: original?.id, theatreId: challenge ? null : theatre?.id, membersOnly: !!theatre && membersOnly, withIds: chosen, ...m }),
      challenge ? 'You’re in. Now see what everyone else made.' : original ? `Your interpretation is up. ${original.owner.displayName} is told.` : 'Your work is up.', true);
    setBusy('');
    if (!id) return; // The form stays filled, so trying again is one tap.
    if (sending) ahead.used(); else ahead.clear();
    track('work_upload', { media_kind: kind, discipline: fields.discipline, tags_count: fields.tags.length });
    if (chosen.length) track('maker_ask', { from: 'upload' });
    if (challenge) track('challenge_enter', { media_kind: kind });
    if (original) track('interpretation_create', { media_kind: kind });
    navigate(challenge ? `/challenges/${challenge.id}` : `/w/${id}`, { state: challenge ? { entered: id } : { fresh: true } });
  };
  return (
    <form className="grid gap-8 lg:grid-cols-[1.15fr_1fr]" onSubmit={(e) => { e.preventDefault(); publish(); }}>
      <div>
        <div role="radiogroup" aria-label="What are you sharing?" className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-line p-1">
          {([[false, 'Upload a file'], [true, 'Write something']] as const).map(([on, label]) => <button key={label} type="button" role="radio" aria-checked={written === on} onClick={() => write(on)} className={`min-h-11 rounded-full px-3 font-medium ${written === on ? 'bg-surface shadow-sm' : 'text-muted hover:text-ink'}`}>{label}</button>)}
        </div>
        {written ? <WordsInput draft={draft} set={set} /> : (
          <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}
            className={`flex min-h-80 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center focus-within:border-green ${over ? 'border-green bg-green-soft' : 'border-[#bdb6a8] bg-surface hover:border-green'}`}>
            <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif,audio/*,video/mp4,video/webm,video/quicktime" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
            {media?.kind === 'image' && <img src={media.previewUrl} alt="Preview of your work" className="hang max-h-[520px] max-w-full rounded-[4px]" />}
            {media?.kind === 'video' && <video src={media.previewUrl} controls className="max-h-[520px] max-w-full rounded-[4px]" />}
            {media?.kind === 'audio' && <audio src={media.previewUrl} controls className="w-full" />}
            {!media && <><ImagePlus size={44} className="text-green" /><span className="text-lg title">Choose a file, or drop it here</span><span className="max-w-sm text-muted">Picture, sound or video</span></>}
            {media && <span className="font-medium text-green underline">Choose a different file</span>}
          </label>
        )}
        {part > 0 && <div className="mt-4"><p id="shrinking">Making your video smaller</p><div role="progressbar" aria-labelledby="shrinking" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)} className="mt-2 h-2 overflow-hidden rounded-full bg-line"><div className="h-full bg-green" style={{ width: `${part * 100}%` }} /></div></div>}
        <p role="alert" className="mt-3 text-danger">{error}</p>
      </div>
      <div className="space-y-5">
        <WorkInputs draft={draft} set={set} only={only} unnamed />
        {challenge ? challenge.theatre && <p className="text-muted">Shown in {challenge.theatre.name}, to {theatreAudience(all?.find((t) => t.id === challenge.theatreId))}.</p> : mine.length > 0 && <div>
          <Field label="Where should it be shown?" hint={theatre?.visibility === 'members' ? 'Only members of this theatre will see it.' : theatre ? undefined : 'Shown on your profile and across KALA.'}>{(fid) => <select id={fid} className="field" value={theatre?.id ?? ''} onChange={(e) => { setWhere(e.target.value); setMembersOnly(false); }}><option value="">All of KALA</option>{mine.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}</Field>
          {theatre?.visibility === 'public' && <Check checked={membersOnly} onChange={setMembersOnly}>Only members of {theatre.name} can see this</Check>}
        </div>}
        {place.field}
        {friends.length > 0 && <details open={!!params.get('with')} className="rounded-2xl border border-line px-4">
          <summary className="flex min-h-12 cursor-pointer items-center font-medium">Made with someone?{chosen.length > 0 && ` ${plural(chosen.length, 'person', 'people')}`}</summary>
          <p className="mb-3 text-muted">They’re asked first.<Tip about="Made with someone">When they say yes, the work carries both names and shows on both profiles.</Tip></p>
          <div className="flex flex-wrap gap-2 pb-4">{friends.map((p) => { const on = chosen.includes(p.id); return <Chip key={p.id} on={on} onClick={() => (on || chosen.length < 5) && setWithIds(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])}>{p.displayName}</Chip>; })}</div>
        </details>}
        <Check checked={own} onChange={setOwn}>I made this work, or I have the right to share it.</Check>
        <Button type="submit" className="w-full" disabled={!!busy}>{busy === 'preparing' ? 'Preparing…' : busy ? 'Sharing…' : 'Publish'}</Button>
      </div>
    </form>
  );
}
