import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Brush, Flag, Image, UsersRound, Layers, Lock, Pencil, Share2, Trash2 } from 'lucide-react';
import { AI_LABELS, type CommentView, Feeling, WorkDetail } from '@kala/types';
import { track } from '@kala/analytics';
import { ago, api, plural, useAct, useGate, useSession, useShare } from '../lib/api';
import { Media } from '../components/Media';
import { MakersDialog } from '../components/together';
import { CollectionTile, Cover, LikeButton, Picked, PinButton, VoteButton, Wall } from '../components/cards';
import { Felt, Perception, Starters } from '../components/Perception';
import { Suggestions } from '../components/Suggestions';
import { ShareCard } from '../components/ShareCard';
import { CollectSheet, ReportDialog } from '../components/dialogs';
import { usePlace } from '../components/PlacePick';
import { toFields, useWorkDraft, WordsInput, WorkInputs } from '../components/WorkForm';
import { Avatar, Button, ButtonLink, Check, Confirm, Dialog, Founding, IconButton, Load, Page } from '../components/ui';
import { Section } from './Home';

export function WorkPage() {
  const { id = '' } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['work', id, me?.id], queryFn: () => api.work(id) });
  return <Page><Load q={q}>{(w) => <Detail key={w.id} w={w} />}</Load></Page>;
}

function Detail({ w }: { w: WorkDetail }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate(), navigate = useNavigate(), share = useShare();
  const fresh = (useLocation().state as { fresh?: boolean } | null)?.fresh;
  const [open, setOpen] = useState<'collect' | 'report' | 'edit' | 'delete' | 'card' | 'makers' | null>(null);
  const close = () => setOpen(null), mine = w.ownerId === me?.id, ours = mine || w.isMaker;
  const { data: challenge } = useQuery({ queryKey: ['challenge', w.challenge?.id, me?.id], queryFn: () => api.challenge(w.challenge!.id), enabled: !!w.challenge && !mine });
  // A member who hasn't responded yet meets the work and one question. The rest waits behind a button.
  const [more, setMore] = useState(false), tucked = !!me && !ours && !w.answered && !w.hidden && !w.askedToMake && challenge?.myVote !== w.id && !more;
  return (
    <>
      {w.hidden && <p role="status" className="mb-5 rounded-xl bg-marigold px-5 py-3">Moderators have hidden this work. Only its artist and KALA moderators can see it.</p>}
      <div className="grid items-start gap-8 lg:grid-cols-[1.6fr_1fr] lg:gap-12">
        <div className="min-w-0 lg:sticky lg:top-24">
          <Media w={w} url={w.mediaUrl} body={w.body} />
        </div>
        <div className="min-w-0">
          <h1 className="text-[34px] leading-[1.1] font-semibold break-words">{w.title}</h1>
          <Link to={`/u/${w.owner.username}`} className="mt-4 flex items-center gap-3"><Avatar person={w.owner} size={46} /><span><span className="block font-semibold">{w.owner.displayName}</span><span className="text-muted">{w.owner.city}</span></span>{w.owner.isFounding && <Founding />}</Link>
          {w.makers.length > 0 && <ul aria-label="Made with">{w.makers.map((p) => <li key={p.id} className="mt-2 flex items-center gap-3"><Link to={`/u/${p.username}`} className="flex min-w-0 items-center gap-3"><Avatar person={p} size={46} /><span className="min-w-0"><span className="block font-semibold">{p.displayName}</span><span className="text-muted">Made it together</span></span></Link>{p.id === me?.id && <button type="button" className="min-h-11 text-muted underline underline-offset-4" onClick={() => act(() => api.removeMaker(w.id, p.id), 'Your name is off this work.')}>Take my name off</button>}</li>)}</ul>}
          {w.asked.length > 0 && <button type="button" className="mt-2 min-h-11 text-left text-muted underline underline-offset-4" onClick={() => setOpen('makers')}>Waiting for {w.asked.map((p) => p.displayName).join(', ')} to say yes</button>}
          {w.askedToMake && <section className="mt-5 rounded-2xl bg-marigold p-5"><h2 className="text-xl font-semibold">Did you make this with {w.owner.displayName}?</h2><p className="mt-1">Say yes, and your name goes beside theirs. It shows on your profile too. You can take it off at any time.</p>
            <div className="mt-3 flex flex-wrap gap-2"><Button className="!bg-ink !text-canvas hover:!bg-black" onClick={() => act(() => api.answerMaker(w.id, true), 'Your name is on it.')}>Yes, add my name</Button><Button look="bare" onClick={() => act(() => api.answerMaker(w.id, false), 'Declined. They aren’t told.')}>No</Button></div></section>}
          {!w.hidden && <div className="mt-6"><Perception w={w} one={(c) => <One key={c.id} c={c} w={w} />} onAddMeaning={() => setOpen('edit')} writeBack={w.myView && <CommentBox workId={w.id} parentId={w.myView.id} placeholder={`Write back to ${w.owner.displayName}`} calm />} /></div>}
          {tucked ? <Button look="quiet" className="mb-6" onClick={() => setMore(true)}>More about this work</Button> : <>
          <div className="my-5 flex flex-wrap items-center gap-1.5">
            <Button onClick={() => gate(() => setOpen('collect'))}><Layers size={19} />{w.collected ? 'In your collections' : 'Collect'}</Button>
            {!ours && <ButtonLink look="soft" to={`/upload/interpret/${w.id}`}><Brush size={18} />Interpret</ButtonLink>}
            <LikeButton work={w} />
            {!w.hidden && <PinButton work={w} />}
            {!w.hidden && <IconButton label="Share work" onClick={() => share('work', `/w/${w.id}`, w.title)}><Share2 size={20} /></IconButton>}
            {mine && !w.hidden && !w.membersOnly && <IconButton label="Make a card for WhatsApp or Instagram" onClick={() => setOpen('card')}><Image size={20} /></IconButton>}
            {mine ? <>{!w.hidden && <IconButton label="People who made this with you" onClick={() => setOpen('makers')}><UsersRound size={20} /></IconButton>}<IconButton label="Edit work" onClick={() => setOpen('edit')}><Pencil size={20} /></IconButton><IconButton label="Delete work" onClick={() => setOpen('delete')}><Trash2 size={20} /></IconButton></>
              : !w.isMaker && <IconButton label="Report work" onClick={() => gate(() => setOpen('report'))}><Flag size={20} /></IconButton>}
          </div>
          {w.original && <Link to={`/w/${w.original.id}`} className="mb-5 flex items-center gap-4 rounded-2xl bg-green-soft p-3 hover:bg-[#d5e2d9]">
            <span className="block size-20 shrink-0 overflow-hidden rounded-[4px] [&>*]:h-full [&>*]:object-cover"><Cover work={w.original} mini /></span>
            <span className="min-w-0"><span className="block text-green-deep">Interprets</span><span className="block font-semibold break-words">{w.original.title}</span><span className="block text-green-deep">{w.original.owner.displayName}</span></span>
          </Link>}
          {(w.challenge || w.picked || w.theatre || w.membersOnly) && <p className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1">{w.picked && <Picked work={w} />}{(w.theatre || w.membersOnly) && <span className="inline-flex items-center gap-1.5">{w.membersOnly && <Lock size={15} />}{w.theatre ? <span>{w.membersOnly ? 'Only for members of ' : 'On stage at '}<Link to={`/theatres/${w.theatre.id}`} className="font-medium text-green underline underline-offset-4">{w.theatre.name}</Link>{w.place && `, ${w.place.name}`}</span> : 'Its theatre has closed, so only you can see this'}</span>}{w.challenge && <span>Made for <Link to={`/challenges/${w.challenge.id}`} className="font-medium text-green underline underline-offset-4">{w.challenge.title}</Link></span>}</p>}
          {challenge?.voting && challenge.canEnter && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-green-soft p-4"><p className="text-green-deep">{challenge.myVote === w.id ? 'This has your vote in the challenge.' : 'Is this your favourite in the challenge?'}</p><VoteButton c={challenge} work={w} /></div>}
          {w.showcases.length > 0 && <p className="mb-5">Shown in {w.showcases.map((s, i) => <span key={s.id}>{i > 0 && ', '}<Link to={`/showcases/${s.id}`} className="font-medium text-green underline underline-offset-4">{s.title}</Link></span>)}</p>}
          {w.description && <p className="text-lg break-words whitespace-pre-line">{w.description}</p>}
          <p className="mt-4 text-muted">{w.discipline}, shared {ago(w.createdAt)}{w.ai && `. ${AI_LABELS[w.ai]}`}{w.noAiTraining ? '. No AI training.' : w.ai && '.'}</p>
          <p className="mt-1 flex flex-wrap gap-x-4">{w.tags.map((t) => <Link key={t} to={`/discover?tab=works&q=${encodeURIComponent(`#${t}`)}`} className="flex min-h-9 items-center text-green hover:underline">#{t}</Link>)}</p>
          <Comments w={w} />
          </>}
        </div>
      </div>
      {!tucked && <div className="mt-16">
        {mine && fresh && <Suggestions title="Your work is up. Now meet someone" />}
        {w.interpretations.length > 0 ? <Section title={plural(w.interpretations.length, 'interpretation')} show={1}><Wall works={w.interpretations} wide below={mine ? (x) => <Button look="bare" className="-ml-5 text-muted" aria-label={`Unlink ${x.title} from my work`} onClick={() => act(() => api.unlinkInterpretation(x.id), 'It’s no longer linked to your work.')}>Unlink</Button> : undefined} /></Section>
          : !ours && !w.hidden && <div className="mb-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green-soft p-6"><p className="max-w-xl text-lg">Does this make you want to make something? Answer it with a picture, a sound or a few lines, and the two stay linked.</p><ButtonLink to={`/upload/interpret/${w.id}`}><Brush size={18} />Interpret this</ButtonLink></div>}
        <Section title="Collected in" show={w.inCollections.length}><div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{w.inCollections.map((c) => <CollectionTile key={c.id} c={c} />)}</div></Section>
        <Section title={`More from ${w.owner.displayName}`} show={w.moreByOwner.length}><Wall works={w.moreByOwner} wide /></Section>
      </div>}
      {open === 'makers' && <MakersDialog w={w} onClose={close} />}
      {open === 'card' && <ShareCard work={w} onClose={close} />}
      {open === 'collect' && <CollectSheet work={w} onClose={close} />}
      {open === 'report' && <ReportDialog type="work" id={w.id} what="this work" onClose={close} />}
      {open === 'edit' && <EditWork w={w} onClose={close} />}
      {open === 'delete' && <Confirm title="Delete this work?" action="Delete" onClose={close} onYes={async () => { const to = `/u/${w.owner.username}`; navigate(to, { replace: true }); await act(() => api.deleteWork(w.id), 'Deleted.'); }}>It will disappear from KALA and from every collection it’s in. Interpretations of it stay, without the link. This can’t be undone.</Confirm>}
    </>
  );
}

function EditWork({ w, onClose }: { w: WorkDetail; onClose: () => void }) {
  const { act } = useAct();
  const { draft, set } = useWorkDraft({ title: w.title, description: w.description, discipline: w.discipline, tags: w.tags.join(', '), noAiTraining: w.noAiTraining, ai: w.ai ?? '', body: w.body, meaning: w.meaning ?? '', wantsFeedback: w.wantsFeedback }), [membersOnly, setMembersOnly] = useState(w.membersOnly);
  const { data: theatres } = useQuery({ queryKey: ['theatres', 'edit'], queryFn: () => api.theatres(), enabled: w.membersOnly || !!w.theatreId });
  // In a members-only theatre there's no choice to make.
  const canChoose = (w.membersOnly || !!w.theatreId) && theatres && theatres.find((t) => t.id === w.theatreId)?.visibility !== 'members';
  const written = w.mediaKind === 'text', place = usePlace(w.theatreId, w.place?.id);
  return (
    <Dialog title="Edit work" onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act(async () => { await api.updateWork(w.id, { ...toFields(draft, written), placeId: await place.resolve(), ...(canChoose ? { membersOnly } : {}) }); return true; }, 'Saved.')) onClose(); }}>
        {written && <WordsInput draft={draft} set={set} />}
        <WorkInputs draft={draft} set={set} />{place.field}{canChoose && <Check checked={membersOnly} onChange={setMembersOnly}>{w.theatre ? `Only members of ${w.theatre.name} can see this` : 'Keep this visible to me alone'}</Check>}<Button type="submit" className="w-full">Save changes</Button>
      </form>
    </Dialog>
  );
}

/** `calm` stays quiet until someone writes in it. `starters` are ways to begin. They're gentle unless the artist asked for more. */
function CommentBox({ workId, parentId, placeholder, calm, starters, onDone }: { workId: string; parentId?: string; placeholder?: string; calm?: boolean; starters?: string[]; onDone?: () => void }) {
  const [body, setBody] = useState(''), box = useRef<HTMLTextAreaElement>(null), { act } = useAct(), gate = useGate();
  return (
    <form className="my-3" onSubmit={(e) => { e.preventDefault(); gate(async () => {
      if (await act(async () => { await api.addComment(workId, body, parentId); return true; })) { track('comment', { is_reply: !!parentId }); setBody(''); onDone?.(); }
    }); }}>
      <textarea ref={box} aria-label={parentId ? 'Write a reply' : 'Write a comment'} className="field" rows={2} maxLength={1000} autoFocus={!!parentId && !calm} placeholder={placeholder ?? (parentId ? 'Write a reply' : 'Write a comment')} value={body} onChange={(e) => setBody(e.target.value)} />
      {!body && starters && <div className="mt-2 text-muted"><Starters words={starters} box={box} onPick={setBody} /></div>}
      {(body || (parentId && !calm)) && <div className="mt-2 flex justify-end gap-2">{onDone && <Button look="bare" onClick={onDone}>Cancel</Button>}<Button type="submit" disabled={!body.trim()}>{parentId ? 'Reply' : 'Comment'}</Button></div>}
    </form>
  );
}

function Comments({ w }: { w: WorkDetail }) {
  const { data: me } = useSession(), mine = w.ownerId === me?.id;
  return (
    <section className="mt-8 border-t border-line pt-6">
      <h2 className="text-xl font-semibold">{w.commentCount ? plural(w.commentCount, 'comment') : 'Comments'}</h2>
      {w.wantsFeedback && !mine && <p className="mt-1 text-green">{w.owner.displayName} would like feedback: what works, and what to try.</p>}
      <CommentBox workId={w.id} starters={mine ? undefined : w.wantsFeedback ? ['What works well is ', 'One thing to try is ', 'I’m curious about '] : ['What stayed with me is ', 'I’d love to know ']} />
      {w.comments.map((c) => <One key={c.id} c={c} w={w} />)}
    </section>
  );
}

/** What an artist can say back with one tap. */
const REPLIES = ['Thank you', 'You saw it', 'Tell me more'];

function One({ c, w }: { c: CommentView & { feeling?: Feeling | null }; w: WorkDetail }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate();
  const [open, setOpen] = useState<'reply' | 'report' | null>(null);
  // Only what people saw carries a feeling, and the artist answers each of those once.
  const quick = c.feeling !== undefined && (w.ownerId === me?.id || w.isMaker) && !c.replies.some((r) => r.authorId === me?.id);
  const say = async (words: string) => { if (await act(async () => { await api.addComment(w.id, words, c.id); return true; }, `${c.author.displayName} is told.`)) track('comment', { is_reply: true }); };
  const link = 'min-h-11 pr-4 text-[15px] text-muted hover:text-ink';
  return (
    <div className="mt-4 flex gap-3">
      <Avatar person={c.author} size={36} />
      <div className="min-w-0 flex-1">
        <p><Link to={`/u/${c.author.username}`} className="font-semibold">{c.author.displayName}</Link> <span className="text-[15px] text-muted">{ago(c.createdAt)}</span></p>
        {c.feeling && <p className="mt-1"><Felt feeling={c.feeling} /></p>}
        <p className="break-words whitespace-pre-line">{c.body}</p>
        {quick && <div className="mt-2 flex flex-wrap gap-2">{REPLIES.map((r) => <Button key={r} look="soft" className="!px-4" onClick={() => say(r)}>{r}</Button>)}</div>}
        <div>
          {!c.parentId && <button type="button" className={link} onClick={() => gate(() => setOpen('reply'))}>{quick ? 'Write back' : 'Reply'}</button>}
          {(c.authorId === me?.id || w.ownerId === me?.id) && <button type="button" className={link} onClick={() => act(() => api.deleteComment(c.id), 'Comment deleted.')}>Delete</button>}
          {c.authorId !== me?.id && <button type="button" className={link} onClick={() => gate(() => setOpen('report'))}>Report</button>}
        </div>
        {open === 'reply' && <CommentBox workId={w.id} parentId={c.id} onDone={() => setOpen(null)} />}
        {open === 'report' && <ReportDialog type="comment" id={c.id} what="this comment" onClose={() => setOpen(null)} />}
        {c.replies.map((r) => <One key={r.id} c={r} w={w} />)}
      </div>
    </div>
  );
}
