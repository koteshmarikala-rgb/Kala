import type { ChallengeCard, TheatreDetail, WorkCard } from '@kala/types';

export type Star = { kind: 'work'; work: WorkCard } | { kind: 'challenge'; challenge: ChallengeCard };

/** What stands at the top of a theatre's page: the directors' choice while it lasts, otherwise the best there is. Null only for an empty theatre. */
export function starOf(t: Pick<TheatreDetail, 'star' | 'works' | 'challenges' | 'loved'>): Star | null {
  const open = t.challenges.filter((c) => c.state === 'open').sort((a, b) => a.endsAt.localeCompare(b.endsAt));
  const chosen = t.star?.kind === 'challenge' ? open.find((c) => c.id === t.star!.id) : undefined;
  if (chosen) return { kind: 'challenge', challenge: chosen };
  const work = t.works.find((w) => t.star?.kind === 'work' && w.id === t.star.id) ?? t.works.find((w) => w.picked);
  if (work) return { kind: 'work', work };
  if (open[0]) return { kind: 'challenge', challenge: open[0] };
  const next = t.loved[0] ?? t.works[0];
  return next ? { kind: 'work', work: next } : null;
}
