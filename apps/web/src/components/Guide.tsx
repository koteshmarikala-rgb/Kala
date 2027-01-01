import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, X } from 'lucide-react';
import { GUIDE, guideNow } from '@kala/business-logic';
import { track } from '@kala/analytics';
import type { GuideProgress, GuideStep } from '@kala/types';
import { api, useSession } from '../lib/api';
import { Tile } from './Logo';
import { Button, ButtonLink } from './ui';

/** Kept in this browser. What someone has done comes from KALA itself, so it's the same on every device. */
interface Kept { started?: boolean; hidden?: boolean; skipped?: GuideStep[] }
const key = (id: string) => `kala-guide-${id}`, listeners = new Set<() => void>(), memory = new Map<string, string>();
const raw = (id: string) => { if (memory.has(id)) return memory.get(id)!; try { return localStorage.getItem(key(id)) ?? '{}'; } catch { return '{}'; } };
const parse = (s: string): Kept => { try { return JSON.parse(s) as Kept; } catch { return {}; } };
const keep = (id: string, k: Kept) => { const s = JSON.stringify(k); memory.set(id, s); try { localStorage.setItem(key(id), s); } catch { /* kept until the page closes */ } listeners.forEach((f) => f()); };
export const restartGuide = (id: string) => keep(id, { started: true });

function useGuide() {
  const { data: me } = useSession(), id = me?.id ?? '';
  const kept = parse(useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => raw(id)));
  const { data: p } = useQuery({ queryKey: ['guide', id], queryFn: () => api.guide(), enabled: !!me?.onboarded && !kept.hidden });
  if (!me || !p || kept.hidden) return null;
  return { id, kept, p, ...guideNow(me.stageRoles, p, kept.skipped), set: (k: Kept) => keep(id, { ...kept, ...k }) };
}

const PICTURE: Record<GuideStep, 0 | 1 | 2 | 3> = { share: 0, mean: 2, feel: 3, say: 2, theatre: 1, meet: 0, reply: 2 };
const GROUND = ['#e5432d', '#231b52', '#f6b022', '#0b7f7a']; // The logo tiles' own backgrounds, for the space around them.
const GO: Record<GuideStep, string> = { share: 'Share something', mean: 'Write what it means', feel: 'Show me one', say: 'Go to the work', theatre: 'See the theatres', meet: 'See their page', reply: 'Read what they saw' };
const linkTo = (s: GuideStep, { at }: GuideProgress) => s === 'share' ? '/upload' : s === 'theatre' ? '/theatres' : s === 'meet' ? `/u/${at.meet}` : `/w/${at[s]}`;

/** First steps on Home, one at a time. It goes by itself once they're done, and waits in Settings once it's put away. */
export function GuideCard() {
  const g = useGuide(), fresh = !!g && !g.kept.started && !!g.current;
  useEffect(() => { if (fresh) g.set({ started: true }); });
  if (!g || (!g.current && !g.kept.started)) return null;
  const { steps, current, p, kept } = g, done = steps.filter((s) => s.done).length, again = (kept.skipped ?? []).some((s) => steps.some((x) => x.step === s && !x.done));
  if (!current) return (
    <section aria-label="Your first steps" className="mb-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green-soft p-5 sm:p-6">
      <div><h2 className="text-2xl font-semibold">{again ? 'That’s all for now' : 'You know your way around'}</h2><p className="mt-1 text-lg text-muted">{again ? 'The steps you left for later are still here when you want them.' : 'Show, feel, reply. That’s all of KALA. Enjoy it.'}</p></div>
      <div className="flex flex-wrap gap-2">{again && <Button look="quiet" onClick={() => g.set({ skipped: [] })}>Show them</Button>}<Button look="soft" onClick={() => g.set({ hidden: true })}>Close</Button></div>
    </section>
  );
  return (
    <section aria-label="Your first steps" className="mb-14 grid overflow-hidden rounded-3xl bg-ink text-white sm:grid-cols-[200px_1fr] lg:grid-cols-[260px_1fr]">
      <div className="flex max-sm:hidden" style={{ background: GROUND[PICTURE[current]] }}><Tile letter={PICTURE[current]} className="w-full self-center" /></div>
      <div className="min-w-0 p-5 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-marigold">{steps.length > 1 ? `Step ${steps.findIndex((s) => s.step === current) + 1} of ${steps.length}` : 'Your first step'}</p>
          <button type="button" aria-label="Put the guide away" title="Put the guide away" onClick={() => g.set({ hidden: true })} className="-my-2 -mr-2 flex size-11 items-center justify-center rounded-full hover:bg-white/10"><X size={22} /></button>
        </div>
        <div className="mt-1 flex items-center gap-4"><Tile letter={PICTURE[current]} className="size-14 shrink-0 rounded-xl sm:hidden" /><h2 className="min-w-0 text-[28px] leading-tight font-semibold sm:text-4xl">{GUIDE[current].title}</h2></div>
        <p className="mt-2 max-w-xl text-lg text-white/80">{GUIDE[current].text}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <ButtonLink to={linkTo(current, p)} className="!bg-marigold !text-ink hover:!bg-[#f2d58d]" onClick={(e) => {
            // Home already has a work to look at, just below.
            const look = current === 'feel' && document.getElementById('look');
            if (look) { e.preventDefault(); look.scrollIntoView({ behavior: 'smooth' }); }
          }}>{GO[current]}<ArrowRight size={19} /></ButtonLink>
          <Button look="bare" className="!text-white hover:!bg-white/10" onClick={() => { track('guide_skip', { step: current }); g.set({ skipped: [...(kept.skipped ?? []), current] }); }}>Later</Button>
        </div>
        {steps.length > 1 && <ol className="mt-6 flex gap-1.5" aria-label={`${done} of ${steps.length} done`}>{steps.map((s) => <li key={s.step} className={`h-1.5 max-w-16 flex-1 rounded-full ${s.done ? 'bg-marigold' : s.step === current ? 'bg-white/70' : 'bg-white/20'}`}><span className="sr-only">{GUIDE[s.step].title}{s.done ? ', done' : ''}</span></li>)}</ol>}
      </div>
    </section>
  );
}

/** Says so when a step has just been done, wherever that was, and leads to the next one. */
export function GuideNext() {
  const g = useGuide(), { pathname } = useLocation(), before = useRef<{ id: string; done: GuideStep[] } | null>(null);
  const [just, setJust] = useState<{ step: GuideStep; on: string } | null>(null), done = g?.p.done, id = g?.id, mine = g?.steps, started = g?.kept.started;
  useEffect(() => {
    if (!done || !id) return;
    const was = before.current; before.current = { id, done };
    if (!started || was?.id !== id) return;
    const fresh = done.find((s) => !was.done.includes(s) && mine!.some((x) => x.step === s));
    if (fresh) { track('guide_step', { step: fresh }); setJust({ step: fresh, on: pathname }); }
  }, [done, id, started]); // eslint-disable-line
  // Home has the next step on it. Everywhere else this stays a while, also on the page a finished form leads to.
  useEffect(() => {
    if (!just) return;
    if (pathname === '/' && just.on !== '/') return setJust(null);
    const t = setTimeout(() => setJust(null), 15_000); return () => clearTimeout(t);
  }, [just, pathname]);
  if (!g || !just) return null;
  const next = g.current, to = next && linkTo(next, g.p), there = !!to && (to === pathname || (just.step === 'feel' && next === 'say')); // The question opens by itself after a feeling.
  return (
    <div role="status" className="absolute inset-x-0 top-full px-4 pt-3">
      <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-ink p-3 pl-4 text-white shadow-xl">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-marigold text-ink"><Check size={20} aria-hidden /></span>
        <p className="min-w-0 flex-1 leading-snug"><span className="sr-only">{GUIDE[just.step].title}: </span>Done.{' '}{next ? <>Next: <strong className="font-semibold">{GUIDE[next].title.toLowerCase()}</strong></> : 'That was the last step.'}</p>
        {to && !there && <Link to={to} onClick={() => setJust(null)} className="flex min-h-11 shrink-0 items-center rounded-full bg-marigold px-4 font-medium text-ink hover:bg-[#f2d58d]">Go</Link>}
        <button type="button" aria-label="Close" onClick={() => setJust(null)} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"><X size={20} /></button>
      </div>
    </div>
  );
}
