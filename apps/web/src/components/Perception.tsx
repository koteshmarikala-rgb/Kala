import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Brush, Droplet, Eye, Leaf, Lightbulb, Smile, UserPlus, type LucideIcon } from 'lucide-react';
import { FEELINGS, type CommentView, type Feeling, type WorkDetail } from '@kala/types';
import { firstName, helloAfter } from '@kala/business-logic';
import { track } from '@kala/analytics';
import { api, plural, useAct, useGate, useSession } from '../lib/api';
import { FollowButton } from './cards';
import { ConnectDialog } from './dialogs';
import { Avatar, Button, ButtonLink } from './ui';

const ICONS: Record<Feeling, LucideIcon> = { moved: Droplet, smile: Smile, calm: Leaf, think: Lightbulb, create: Brush };
const name = (w: WorkDetail) => firstName(w.owner);

/** One tap to say how a work feels. The artist sees what people felt instead. */
export function Feelings({ w }: { w: WorkDetail }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate();
  const count = (f: Feeling) => w.feelings.find((x) => x.feeling === f)?.count ?? 0;
  if (w.ownerId === me?.id || w.isMaker) return w.feelings.length ? (
    <section className="mb-6"><h2 className="mb-3 text-xl font-semibold">What people felt</h2>
      <ul className="flex flex-wrap gap-2">{w.feelings.map(({ feeling, count: n }) => { const Icon = ICONS[feeling]; return <li key={feeling} className="flex min-h-11 items-center gap-2 rounded-full bg-marigold px-4"><Icon size={18} aria-hidden />{FEELINGS[feeling]}<span className="font-semibold tabular-nums">{n}</span></li>; })}</ul></section>
  ) : null;
  const pick = (f: Feeling) => gate(() => { const on = w.feeling !== f; if (on) track('feeling', { feeling: f }); act(() => api.setFeeling(w.id, on ? f : null)); });
  return (
    <section className="mb-6"><h2 className="mb-3 font-semibold">How does it make you feel?</h2>
      <div className="flex flex-wrap gap-2">{(Object.keys(FEELINGS) as Feeling[]).map((f) => { const Icon = ICONS[f], on = w.feeling === f; return (
        <button key={f} type="button" aria-pressed={on} onClick={() => pick(f)} className={`flex min-h-11 items-center gap-2 rounded-full border px-4 ${on ? 'border-marigold bg-marigold font-medium' : 'border-line bg-surface hover:border-ink/40'}`}><Icon size={18} aria-hidden />{FEELINGS[f]}{count(f) > 0 && <span className="text-[15px] tabular-nums opacity-75">{count(f)}</span>}</button>); })}</div>
    </section>
  );
}

/** Ways to begin, for people who don't know what to say. Choosing one puts the cursor after it, in the box called `box`. */
export const Starters = ({ words, box, onPick }: { words: string[]; box: RefObject<HTMLTextAreaElement | null>; onPick: (w: string) => void }) => (
  <div className="flex flex-wrap gap-2">{words.map((w) => <button key={w} type="button" onClick={() => { onPick(w); requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(w.length, w.length); }); }} className="min-h-11 rounded-full border border-current/35 px-3.5 text-[15px] hover:border-current">{w.trim()}…</button>)}</div>
);

/**
 * "What did you see in this?" The viewer answers before anything is given away: then their words stand beside the artist's.
 * `one` shows a view with its replies. The page passes it in, because it draws comments the same way.
 */
export function Perception({ w, one, onAddMeaning, from = 'work' }: { w: WorkDetail; one?: (c: CommentView) => ReactNode; onAddMeaning?: () => void; from?: 'work' | 'home' }) {
  const { data: me } = useSession(), { act } = useAct(), gate = useGate();
  const [body, setBody] = useState(''), box = useRef<HTMLTextAreaElement>(null);
  const others = w.viewCount - (w.myView ? 1 : 0);

  if (w.isMaker && !w.meaning && !w.views.length) return null;
  if (w.ownerId === me?.id || w.isMaker) return (
    <section className="mb-6 rounded-2xl bg-ink p-5 text-white sm:p-6">
      {(w.meaning || !w.isMaker) && <h2 className="text-xl font-semibold">What it means to {w.isMaker ? name(w) : 'you'}</h2>}
      {w.meaning ? <p className="mt-2 text-lg break-words whitespace-pre-line">{w.meaning}</p> : !w.isMaker && <p className="mt-2 text-white/75">Write a few lines. People read them after they’ve said what they saw, so nobody’s view is spoiled.</p>}
      {onAddMeaning && <Button look="bare" className="mt-3 border border-white/50 !text-white hover:!bg-white/10" onClick={onAddMeaning}>{w.meaning ? 'Change it' : 'Add your meaning'}</Button>}
      {w.views.length > 0 && one ? <><h2 className="mt-7 border-t border-white/20 pt-5 text-xl font-semibold">{plural(w.views.length, 'person', 'people')} told you what they saw</h2><div className="-mx-2 mt-3 rounded-xl bg-surface px-4 pt-1 pb-4 text-ink sm:mx-0">{w.views.map(one)}</div></>
        : <p className="mt-5 border-t border-white/20 pt-4 text-white/75">What people see in it will appear here.</p>}
    </section>
  );

  if (!w.myView) {
    const waiting = [w.hasMeaning && `what it means to ${name(w)}`, others > 0 && `what ${plural(others, 'other person', 'other people')} saw`].filter(Boolean).join(', and ');
    return (
      <form className="mb-6 rounded-2xl bg-ink p-5 text-white sm:p-6" onSubmit={(e) => { e.preventDefault(); gate(async () => { if (await act(async () => { await api.shareView(w.id, body); return true; })) track('view_share', { from }); }); }}>
        <h2 className="flex items-center gap-2.5 text-xl font-semibold"><Eye size={22} className="shrink-0 text-marigold" aria-hidden />What did you see in this?</h2>
        <p className="mt-1.5 text-white/75">There’s no wrong answer. {waiting ? `Say yours, and you’ll see ${waiting}.` : `${name(w)} would love to know.`}</p>
        <textarea ref={box} aria-label="What did you see in this?" className="field my-3 !text-ink" rows={3} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
        {body.trim() ? <Button type="submit" className="w-full !bg-marigold !text-ink hover:!bg-[#f2d58d]">Share what I saw</Button> : <Starters words={['It reminds me of ', 'I notice ', 'It feels like ']} box={box} onPick={setBody} />}
      </form>
    );
  }

  return (
    <section className="mb-6" aria-label="Two ways of seeing it">
      <div className={`grid overflow-hidden rounded-2xl ${from === 'home' ? '' : 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2'}`}>
        <div className="bg-marigold p-5"><h2 className="font-semibold">You saw</h2><p className="mt-1.5 text-lg leading-snug break-words whitespace-pre-line">{w.myView.body}</p>
          <button type="button" className="mt-1 min-h-11 text-[15px] underline underline-offset-4" onClick={() => act(() => api.deleteComment(w.myView!.id), 'Taken back.')}>Take it back</button></div>
        <div className="bg-ink p-5 text-white"><h2 className="font-semibold text-marigold">{w.meaning ? `${name(w)} meant` : name(w)}</h2><p className={`mt-1.5 text-lg leading-snug break-words whitespace-pre-line ${w.meaning ? '' : 'text-white/75'}`}>{w.meaning ?? `hasn’t written down what it means yet, and has been told what you saw.`}</p></div>
      </div>
      {one && w.myView.replies.length > 0 && <div className="pl-2">{w.myView.replies.map(one)}</div>}
      {one && w.views.length > 0 && <><h3 className="mt-6 text-lg font-semibold">What others saw</h3>{w.views.map(one)}</>}
      <Meet w={w} saw={w.myView.body} />
    </section>
  );
}

/** The step after understanding a work: knowing the person who made it. */
function Meet({ w, saw }: { w: WorkDetail; saw: string }) {
  const { data: me } = useSession(), [saying, setSaying] = useState(false);
  const { data: them } = useQuery({ queryKey: ['profile', w.owner.username, me?.id], queryFn: () => api.profile(w.owner.username) });
  if (!me || !them) return null;
  const free = them.connection === 'none', asked = them.connection === 'incoming';
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-green-soft p-4">
      <Avatar person={w.owner} size={44} /><p className="min-w-0 flex-1 basis-40 font-medium">{free ? `You’ve seen something of ${name(w)}’s. Say hello?` : asked ? `${name(w)} would like to connect with you.` : `Stay close to ${name(w)}’s work.`}</p>
      <div className="flex flex-wrap gap-2">
        {free && <Button onClick={() => setSaying(true)}><UserPlus size={18} />Say hello</Button>}
        {asked && <ButtonLink to="/connections">Answer</ButtonLink>}
        {!them.following && <FollowButton person={them} source="work" />}
        <ButtonLink look="quiet" to={`/upload/interpret/${w.id}`}><Brush size={18} />Answer with art</ButtonLink>
        {w.theatre && <ButtonLink look="quiet" to={`/theatres/${w.theatre.id}`}>See {w.theatre.name}</ButtonLink>}
      </div>
      {saying && <ConnectDialog person={w.owner} source="view" note={helloAfter(me, w.owner, w.title, saw)} onClose={() => setSaying(false)} />}
    </div>
  );
}
