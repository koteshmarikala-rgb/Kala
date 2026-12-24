import type { Discipline, Profile, Work } from '@kala/types';
import { DAY } from './limits';

/** v2 weights (SOP section 13, engineering spec section 8). Review monthly. */
export const ARTIST_WEIGHTS = { interests: 30, collections: 30, styles: 15, engagement: 15, location: 10, foundingBonus: 5 };
export const FEED_WEIGHTS = { interests: 25, collections: 25, relationship: 20, engagement: 15, freshness: 10, location: 5 };

export function jaccard<T>(a: Iterable<T>, b: Iterable<T>): number {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n / (A.size + B.size - n);
}

const shared = <T>(a: Iterable<T>, b: Set<T>) => [...new Set(a)].filter((x) => b.has(x));
const list = (xs: string[]) => xs.slice(0, 2).map((x) => x.toLowerCase()).join(' and ');

/** What the ranking knows about someone's taste. */
export interface Taste {
  profile: Pick<Profile, 'id' | 'city' | 'interests' | 'disciplines'>;
  /** Work id to best rank (0 is the top) across their visible collections. */
  collected: Map<string, number>;
  /** Tags on work they made, liked or collected. */
  tags: Set<string>;
  /** Tags on work they liked, collected, commented on or interpreted. */
  engagedTags: Set<string>;
}

/** Overlap of two people's collections, with top-ranked works counting more. */
export function collectionSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  const weight = (m: Map<string, number>, id: string) => (m.has(id) ? 1 / (1 + m.get(id)! * 0.25) : 0);
  let both = 0, all = 0;
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    both += Math.min(weight(a, id), weight(b, id));
    all += Math.max(weight(a, id), weight(b, id));
  }
  return all ? both / all : 0;
}

const sameCity = (a: string, b: string) => !!a && a.toLowerCase() === b.toLowerCase();

export function scoreArtist(me: Taste, them: Taste, theirWorkIds: Set<string>, isFounding: boolean) {
  const W = ARTIST_WEIGHTS;
  const reasons: [number, string][] = [];
  const add = (points: number, reason: string) => { if (points > 0) reasons.push([points, reason]); return points; };

  const common = [...me.collected.keys()].filter((id) => them.collected.has(id)).length;
  const ofTheirs = [...me.collected.keys()].filter((id) => theirWorkIds.has(id)).length;
  const interests = shared(me.profile.interests, new Set(them.profile.interests));
  const tags = shared(me.tags, them.tags);

  let score = add(W.collections * Math.min(1, collectionSimilarity(me.collected, them.collected) * 2.5),
    `${common} ${common === 1 ? 'work' : 'works'} in common with your collections`);
  // Collecting someone's work is a taste signal too, so it can fill the collection share.
  if (ofTheirs) score = Math.max(score, add(W.collections * Math.min(1, ofTheirs * 0.4), `You collected ${ofTheirs === 1 ? 'a work' : `${ofTheirs} works`} of theirs`));
  score += add(W.interests * Math.min(1, jaccard(me.profile.interests, them.profile.interests) * 2), `Also loves ${list(interests)}`);
  score += add(W.styles * Math.min(1, jaccard(me.tags, them.tags) + (jaccard(me.profile.disciplines, them.profile.disciplines) / 2)),
    tags.length ? `You both return to ${list(tags)}` : 'Works in an art form you chose');
  score += add(W.engagement * Math.min(1, jaccard(me.engagedTags, them.engagedTags) * 1.5), 'Responds to the same kind of work');
  if (sameCity(me.profile.city, them.profile.city)) score += add(W.location, `Also in ${them.profile.city}`);
  if (isFounding) score += add(W.foundingBonus, 'Founding member');
  reasons.sort((a, b) => b[0] - a[0]);
  return { score: Math.min(100, Math.round(score)), reasons: reasons.map((r) => r[1]) };
}

export function scoreWork(me: Taste, work: Pick<Work, 'tags' | 'discipline' | 'id' | 'createdAt'>, ctx: {
  ownerCity: string; ownerName: string; relationship: 'connected' | 'following' | null;
  /** Works that are collected next to things I collected. */
  nearMyCollections: Set<string>;
  recentEngagement: number; now: number;
}) {
  const W = FEED_WEIGHTS;
  const mine = new Set([...me.profile.interests.map((i) => i.toLowerCase()), ...me.tags]);
  const tags = shared(work.tags, mine);
  const discipline = me.profile.disciplines.includes(work.discipline);
  const parts: [number, string][] = [
    [W.interests * Math.min(1, tags.length * 0.4 + (discipline ? 0.3 : 0)), tags.length ? `Because you like ${list(tags)}` : `Because you chose ${work.discipline.toLowerCase()}`],
    [ctx.nearMyCollections.has(work.id) ? W.collections : 0, 'Collected alongside works you collected'],
    [ctx.relationship === 'connected' ? W.relationship : ctx.relationship ? W.relationship * 0.75 : 0,
      ctx.relationship === 'connected' ? `You’re connected with ${ctx.ownerName}` : `You follow ${ctx.ownerName}`],
    [W.engagement * Math.min(1, ctx.recentEngagement / 6), 'People are collecting this now'],
    [W.freshness * Math.exp(-(ctx.now - Date.parse(work.createdAt)) / (14 * DAY)), 'New on KALA'],
    [sameCity(me.profile.city, ctx.ownerCity) ? W.location : 0, `Made in ${ctx.ownerCity}`],
  ];
  const best = parts.reduce((a, b) => (b[0] > a[0] ? b : a));
  return { score: parts.reduce((s, p) => s + p[0], 0), reason: best[1] };
}

/** Keeps score order, but never lets more than three in a row share an art form when another is available. */
export function diversify<T>(sorted: T[], disciplineOf: (x: T) => Discipline | undefined, maxRun = 3): T[] {
  const rest = [...sorted], out: T[] = [];
  while (rest.length) {
    const tail = out.slice(-maxRun).map(disciplineOf);
    const blocked = tail.length === maxRun && tail.every((d) => d === tail[0]) ? tail[0] : null;
    const i = blocked ? rest.findIndex((x) => disciplineOf(x) !== blocked) : 0;
    out.push(...rest.splice(Math.max(0, i), 1));
  }
  return out;
}
