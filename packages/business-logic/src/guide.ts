import type { GuideProgress, GuideStep, StageRole } from '@kala/types';

/**
 * The first steps on KALA, in the order they're shown, for the website, the phone app and the written guide.
 * The words name no buttons or pages, because those differ between the website and the app.
 */
export const GUIDE: Record<GuideStep, { title: string; text: string }> = {
  share: { title: 'Share something', text: 'A picture, a sound, a video or a few lines. It doesn’t have to be finished.' },
  mean: { title: 'Say what it means', text: 'A few lines about your work. People read them after they’ve told you how it feels.' },
  feel: { title: 'Feel something', text: 'Open a work and tap how it makes you feel. There’s no wrong answer.' },
  say: { title: 'Say what you saw', text: 'A few words are enough. The person who made it will read them.' },
  theatre: { title: 'Find your theatre', text: 'A theatre is a place for your university, your city or your friends. Join one, or start one.' },
  meet: { title: 'Meet someone', text: 'Follow someone whose work you like, or say hello.' },
  reply: { title: 'Reply to someone', text: 'Somebody told you what they saw in your work. One tap is enough.' },
};

const ARTIST: GuideStep[] = ['share', 'mean', 'feel', 'theatre', 'reply'], VIEWER: GuideStep[] = ['feel', 'say', 'theatre', 'meet'];

/** What a client knows about a member, newest first. Both clients bring these facts, and the rules are here. */
export interface GuideFacts {
  /** The member's own works. */
  mine: { id: string; hasMeaning: boolean }[];
  /** Works by other people that the member may see. */
  others: { id: string; by: string }[];
  /** Works by other people that the member chose a feeling for, and ones they said something about. */
  felt: string[];
  said: string[];
  /** The member's works where somebody still waits for an answer. */
  waiting: string[];
  replied: boolean;
  inTheatre: boolean;
  metSomeone: boolean;
}

/** What the member has done, and where the next steps can happen. A step with nothing behind it has no `at`. */
export function guideProgress(f: GuideFacts): GuideProgress {
  const answered = new Set([...f.felt, ...f.said]), said = new Set(f.said);
  const done: GuideStep[] = [
    ...(f.mine.length ? ['share' as const] : []), ...(f.mine.some((w) => w.hasMeaning) ? ['mean' as const] : []),
    ...(answered.size ? ['feel' as const] : []), ...(said.size ? ['say' as const] : []),
    ...(f.inTheatre ? ['theatre' as const] : []), ...(f.metSomeone ? ['meet' as const] : []), ...(f.replied ? ['reply' as const] : []),
  ];
  const known = (f.others.find((w) => answered.has(w.id)) ?? f.others[0])?.by;
  return {
    done,
    at: {
      share: '', theatre: '',
      mean: f.mine.find((w) => !w.hasMeaning)?.id,
      feel: f.others.find((w) => !answered.has(w.id))?.id,
      // Best said about the work they have just felt something for.
      say: f.others.find((w) => answered.has(w.id) && !said.has(w.id))?.id ?? f.others.find((w) => !said.has(w.id))?.id,
      meet: known,
      reply: f.waiting[0],
    },
  };
}

export interface GuideNow { steps: { step: GuideStep; done: boolean }[]; current: GuideStep | null }

/**
 * The steps for this member and the one to show now. Someone here to show their work gets the artist's steps.
 * `mean` waits for a first work, and steps with nothing behind them are left out until there is something.
 */
export function guideNow(roles: StageRole[], p: GuideProgress, skipped: GuideStep[] = []): GuideNow {
  const artist = roles.includes('performer'), has = (s: GuideStep) => p.done.includes(s);
  const steps = (artist ? ARTIST : VIEWER)
    .filter((s) => has(s) || p.at[s] !== undefined || (s === 'mean' && !has('share')))
    .map((step) => ({ step, done: has(step) }));
  return { steps, current: steps.find((s) => !s.done && !skipped.includes(s.step) && p.at[s.step] !== undefined)?.step ?? null };
}
