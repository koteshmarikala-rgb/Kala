import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router';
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

export const Felt = ({ feeling, count, className = '' }: { feeling: Feeling; count?: number; className?: string }) => { const Icon = ICONS[feeling]; return <span className={`inline-flex items-center gap-1.5 rounded-full bg-marigold px-3 py-0.5 text-[15px] whitespace-nowrap ${className}`}><Icon size={15} aria-hidden />{FEELINGS[feeling]}{count !== undefined && <span className="font-semibold tabular-nums">{count}</span>}</span>; };

/** Ways to begin, for people who don't know what to say. Choosing one puts the cursor after it, in the box called `box`. */
export const Starters = ({ words, box, onPick }: { words: string[]; box: RefObject<HTMLTextAreaElement | null>; onPick: (w: string) => void }) => (
  <div className="flex flex-wrap gap-2">{words.map((w) => <button key={w} type="button" onClick={() => { onPick(w); requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(w.length, w.length); }); }} className="min-h-11 rounded-full border border-current/35 px-3.5 text-[15px] hover:border-current">{w.trim()}…</button>)}</div>
);

type One = (c: CommentView) => ReactNode;
type Props = { w: WorkDetail; one?: One; writeBack?: ReactNode; onAddMeaning?: () => void; from?: 'work' | 'home' };

/**
 * One loop between artist and viewer. The viewer taps a feeling, may say what they saw, and then meets the artist's meaning.
 * The artist gets a card for each person, and answers it with one tap.
 * `one` shows a view with its replies. The page passes it in, because it draws comments the same way.
 */
export function Perception(p: Props) {
  const { data: me } = useSession();
  return p.w.ownerId === me?.id || p.w.isMaker ? <Heard {...p} /> : <Feel {...p} />;
}

function Heard({ w, one, onAddMeaning }: Props) {
  const [all, setAll] = useState(false), { data: me } = useSession(), people = w.views.length + w.felt.length, line = 'flex items-center gap-3 py-2';
  // Those still waiting come first. The order stays while the page is open, so a card doesn't jump away once it's answered.
  const silent = (c: CommentView) => !c.replies.some((r) => r.authorId === me?.id), waiting = w.isMaker ? 0 : w.views.filter(silent).length;
  const [first] = useState(() => new Set(w.views.filter(silent).map((c) => c.id))), views = [...w.views].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)));
  return (
    <>
      {people > 0 && <section className="mb-6"><h2 className="text-xl font-semibold">{waiting ? `${plural(waiting, 'person is', 'people are')} waiting to hear from you` : 'What people felt'}</h2>
        {w.feelings.length > 0 && <p className="mt-3 flex flex-wrap gap-2">{w.feelings.map((f) => <Felt key={f.feeling} {...f} className="min-h-9" />)}</p>}
        {one && w.views.length > 0 && <ul className="mt-4 space-y-3">{(all ? views : views.slice(0, 5)).map((c) => <li key={c.id} className="hang flow-root rounded-2xl bg-surface px-4 pb-3">{one(c)}</li>)}</ul>}
        {w.felt.length > 0 && <ul className="mt-4 divide-y divide-line">{(all ? w.felt : w.felt.slice(0, 5)).map((f) => <li key={f.person.id}><Link to={`/u/${f.person.username}`} className={line}><Avatar person={f.person} size={36} /><span className="min-w-0 flex-1 truncate font-semibold">{f.person.displayName}</span><Felt feeling={f.feeling} /></Link></li>)}</ul>}
        {!all && (w.views.length > 5 || w.felt.length > 5) && <Button look="quiet" className="mt-3" onClick={() => setAll(true)}>Show everyone</Button>}
      </section>}
      {(w.meaning || !w.isMaker) && <section className="mb-6 rounded-2xl bg-ink p-5 text-white sm:p-6">
        <h2 className="text-xl font-semibold">What it means to {w.isMaker ? name(w) : 'you'}</h2>
        <p className={`mt-2 break-words whitespace-pre-line ${w.meaning ? 'text-lg' : 'text-white/75'}`}>{w.meaning ?? 'Write a few lines. People read them after they’ve said how it feels, so nobody’s view is spoiled.'}</p>
        {onAddMeaning && !w.isMaker && <Button look="bare" className="mt-3 border border-white/50 !text-white hover:!bg-white/10" onClick={onAddMeaning}>{w.meaning ? 'Change it' : 'Add your meaning'}</Button>}
      </section>}
      {!people && <p className="mb-6 text-muted">When someone tells you how it feels, they’ll appear here.</p>}
    </>
  );
}

function Feel({ w, one, writeBack, from = 'work' }: Props) {
  const { act } = useAct(), gate = useGate();
  // The question follows a tap. Someone who comes back later goes straight to what the artist meant.
  const [asking, setAsking] = useState(false), [body, setBody] = useState(''), box = useRef<HTMLTextAreaElement>(null);
  const count = (f: Feeling) => w.feelings.find((x) => x.feeling === f)?.count ?? 0;
  const pick = (f: Feeling) => gate(() => {
    const on = w.feeling !== f;
    if (on) track('feeling', { feeling: f });
    if (on && !w.answered) setAsking(true);
    if (!on) setAsking(false);
    act(() => api.setFeeling(w.id, on ? f : null));
  });
  const question = asking && !w.myView, open = w.answered && !question;
  return (
    <>
      <section className="mb-6"><h2 className="mb-3 text-xl font-semibold">How does it make you feel?</h2>
        <div className="flex flex-wrap gap-2">{(Object.keys(FEELINGS) as Feeling[]).map((f) => { const Icon = ICONS[f], on = w.feeling === f; return (
          <button key={f} type="button" aria-pressed={on} onClick={() => pick(f)} className={`flex min-h-11 items-center gap-2 rounded-full border px-4 ${on ? 'border-marigold bg-marigold font-medium' : 'border-line bg-surface hover:border-ink/40'}`}><Icon size={18} aria-hidden />{FEELINGS[f]}{count(f) > 0 && <span className="text-[15px] tabular-nums opacity-75">{count(f)}</span>}</button>); })}</div>
        {!w.answered && !question && <p className="mt-3 text-muted">{w.hasMeaning ? `Tap one, and you’ll see what it means to ${name(w)}. ` : `Tap one, and ${name(w)} will know. `}<button type="button" className="min-h-11 underline underline-offset-4" onClick={() => gate(() => setAsking(true))}>Or use your own words</button></p>}
      </section>
      {question && <form className="mb-6 rounded-2xl bg-ink p-5 text-white sm:p-6" onSubmit={(e) => { e.preventDefault(); gate(async () => { if (await act(async () => { await api.shareView(w.id, body); return true; })) { track('view_share', { from }); setAsking(false); } }); }}>
        <h2 className="flex items-center gap-2.5 text-xl font-semibold"><Eye size={22} className="shrink-0 text-marigold" aria-hidden />What did you see in this?</h2>
        <textarea ref={box} aria-label="What did you see in this?" className="field my-3 !text-ink" rows={2} maxLength={1000} placeholder="There’s no wrong answer" value={body} onChange={(e) => setBody(e.target.value)} />
        {!body.trim() && <Starters words={['It reminds me of ', 'I notice ', 'It feels like ']} box={box} onPick={setBody} />}
        <div className="mt-3 flex flex-wrap gap-2">{body.trim() && <Button type="submit" className="!bg-marigold !text-ink hover:!bg-[#f2d58d]">Share what I saw</Button>}<Button look="bare" className="!text-white hover:!bg-white/10" onClick={() => setAsking(false)}>{w.answered ? 'Skip' : 'Cancel'}</Button></div>
      </form>}
      {open && <section className="mb-6" aria-label="Two ways of seeing it">
        <div className={`grid overflow-hidden rounded-2xl ${!w.myView ? '' : from === 'home' ? '' : 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2'}`}>
          {w.myView && <div className="bg-marigold p-5"><h2 className="font-semibold">You saw</h2><p className="mt-1.5 text-lg leading-snug break-words whitespace-pre-line">{w.myView.body}</p>
            <button type="button" className="mt-1 min-h-11 text-[15px] underline underline-offset-4" onClick={() => act(() => api.deleteComment(w.myView!.id), 'Taken back.')}>Take it back</button></div>}
          <div className="bg-ink p-5 text-white"><h2 className="font-semibold text-marigold">{w.meaning ? `${name(w)} meant` : name(w)}</h2><p className={`mt-1.5 text-lg leading-snug break-words whitespace-pre-line ${w.meaning ? '' : 'text-white/75'}`}>{w.meaning ?? `hasn’t written down what it means yet, and has been told ${w.myView ? 'what you saw' : 'how you felt'}.`}</p>
            {!w.myView && <button type="button" className="mt-2 min-h-11 text-[15px] text-white/75 underline underline-offset-4" onClick={() => setAsking(true)}>Say what you saw</button>}</div>
        </div>
        {one && !!w.myView?.replies.length && <div className="mt-4 flow-root rounded-2xl bg-surface px-4 pb-3">{w.myView.replies.map(one)}{writeBack}</div>}
        <Meet w={w} saw={w.myView?.body} />
        {one && w.views.length > 0 && <details className="mt-3"><summary className="flex min-h-11 items-center font-medium">What {plural(w.views.length, 'other person', 'other people')} saw</summary>{w.views.map(one)}</details>}
      </section>}
    </>
  );
}

/** The step after understanding a work: knowing the person who made it. */
function Meet({ w, saw }: { w: WorkDetail; saw?: string }) {
  const { data: me } = useSession(), [saying, setSaying] = useState(false);
  const { data: them } = useQuery({ queryKey: ['profile', w.owner.username, me?.id], queryFn: () => api.profile(w.owner.username) });
  if (!me || !them) return null;
  const free = them.connection === 'none', asked = them.connection === 'incoming', close = them.connection === 'connected';
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-green-soft p-4">
      <Avatar person={w.owner} size={44} /><p className="min-w-0 flex-1 basis-40 font-medium">{free ? `You’ve seen something of ${name(w)}’s. Say hello?` : asked ? `${name(w)} would like to connect with you.` : `Stay close to ${name(w)}’s work.`}</p>
      <div className="flex flex-wrap gap-2">
        {free && <Button onClick={() => setSaying(true)}><UserPlus size={18} />Say hello</Button>}
        {asked && <ButtonLink to="/connections">Answer</ButtonLink>}
        {close && <ButtonLink to={`/messages/${w.owner.username}`}>Talk in private</ButtonLink>}
        {!them.following && <FollowButton person={them} source="work" />}
        <ButtonLink look="quiet" to={`/upload/interpret/${w.id}`}><Brush size={18} />Answer with art</ButtonLink>
        {w.theatre && <ButtonLink look="quiet" to={`/theatres/${w.theatre.id}`}>See {w.theatre.name}</ButtonLink>}
      </div>
      {saying && <ConnectDialog person={w.owner} source="view" note={helloAfter(me, w.owner, w.title, saw)} onClose={() => setSaying(false)} />}
    </div>
  );
}
