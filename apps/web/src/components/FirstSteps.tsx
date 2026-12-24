import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import type { TheatreDetail } from '@kala/types';
import { useSession } from '../lib/api';

export type Step = 'edit' | 'work' | 'invite' | 'news' | 'challenge';
const HIDDEN = 'kala-theatre-steps';
const hiddenIds = (): string[] => { try { return JSON.parse(localStorage.getItem(HIDDEN) ?? '[]') as string[]; } catch { return []; } };

const stepsOf = (t: TheatreDetail, notices: number): { key: Step; done: boolean; title: string; text: string }[] => [
  { key: 'edit', done: !!t.about, title: 'Say who it’s for', text: 'One or two lines, and the city.' },
  { key: 'work', done: t.works.length > 0, title: 'Put a first work on stage', text: 'A photo, a poem, a short video.' },
  { key: 'invite', done: t.memberCount > 1, title: 'Invite people', text: 'A link, or a poster with a QR code.' },
  { key: 'news', done: notices > 0, title: 'Post a notice', text: 'Members see it on their homepage.' },
  { key: 'challenge', done: t.challenges.length > 0, title: 'Start a challenge', text: 'One idea for everyone to answer.' },
];

/** How many steps the director still sees. None once they have hidden the list. */
export const stepsLeft = (t: TheatreDetail, notices: number) => !t.canManage || t.role !== 'director' || hiddenIds().includes(t.id) ? 0 : stepsOf(t, notices).filter((s) => !s.done).length;

/** What a director can do to get a new theatre going. Goes away by itself when everything is done. */
export function FirstSteps({ t, notices, onStep, onHide, page }: { t: TheatreDetail; notices: number; onStep: (s: Step) => void; onHide?: () => void; page?: boolean }) {
  const { data: me } = useSession(), [, redraw] = useState(0);
  const left = stepsLeft(t, notices);
  if (!me || !left) return null;
  const steps = stepsOf(t, notices), next = steps.find((s) => !s.done)!.key;
  const hide = () => { try { localStorage.setItem(HIDDEN, JSON.stringify([...hiddenIds(), t.id])); } catch { /* storage refused */ } redraw((n) => n + 1); onHide?.(); };
  const H = page ? 'h2' : 'h4';
  return (
    <section className={page ? 'mb-14' : 'mt-6'} aria-label={`First steps for ${t.name}`}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
        <H className={page ? 'text-[28px] leading-tight font-semibold' : 'text-xl font-semibold'}>Set the stage<span className="ml-3 text-base font-normal text-muted">{steps.length - left} of {steps.length} done</span></H>
        <button type="button" onClick={hide} className="min-h-11 text-muted underline underline-offset-4">Hide this</button>
      </div>
      <ol className="grid gap-3 lg:grid-cols-5">{steps.map((s, i) => {
        const body = <>
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-full font-semibold ${s.done ? 'bg-green text-white' : s.key === next ? 'bg-ink text-marigold' : 'bg-green-soft text-green-deep'}`}>{s.done ? <Check size={20} aria-hidden /> : i + 1}</span>
          <span className="min-w-0 flex-1"><span className="block text-lg leading-snug font-semibold">{s.title}</span><span className="block text-muted">{s.done ? 'Done' : s.text}</span></span>
          {!s.done && <ArrowRight size={20} aria-hidden className="shrink-0 max-lg:self-center" />}
        </>, box = 'flex h-full w-full items-start gap-4 rounded-2xl p-4 text-left lg:flex-col lg:gap-3';
        return <li key={s.key}>{s.done ? <div className={`${box} bg-green-soft`}>{body}</div> : <button type="button" onClick={() => onStep(s.key)} className={`${box} hang ${s.key === next ? 'bg-marigold hover:bg-[#f2d58d] [&_.text-muted]:text-ink/80' : 'bg-surface hover:bg-white'}`}>{body}</button>}</li>;
      })}</ol>
    </section>
  );
}

/** A lit stage with nobody on it yet, for theatres without a work to show. */
export const EmptyStage = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" role="img" aria-label="An empty stage, lit and ready" className={className}>
    <path fill="#231b52" d="M0 0h600v400H0z" />
    <path fill="#f6b022" fillOpacity=".28" d="M270 0h60l110 300H160z" />
    <path fill="#0b7f7a" d="M0 290h600v110H0z" />
    <ellipse cx="300" cy="305" rx="142" ry="26" fill="#f6b022" />
    <path fill="#e5432d" d="M0 0h128c4 120-20 220-74 300H0zM600 0H472c-4 120 20 220 74 300h54z" />
    <path stroke="#231b52" strokeOpacity=".22" strokeWidth="7" fill="none" d="M42 0c2 120-6 220-24 300M86 0c4 110-14 200-46 270M558 0c-2 120 6 220 24 300M514 0c-4 110 14 200 46 270" />
    <path fill="#e5432d" d="M0 0h600v40a50 34 0 0 1-100 0 50 34 0 0 1-100 0 50 34 0 0 1-100 0 50 34 0 0 1-100 0 50 34 0 0 1-100 0A50 34 0 0 1 0 40z" />
    <g fill="#231b52"><circle cx="150" cy="378" r="26" /><circle cx="225" cy="384" r="26" /><circle cx="300" cy="378" r="26" /><circle cx="375" cy="384" r="26" /><circle cx="450" cy="378" r="26" /></g>
  </svg>
);
