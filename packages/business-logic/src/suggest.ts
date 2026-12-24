import type { ArtistCard, Profile, Suggestion, TheatreCard } from '@kala/types';

const NOTE = 300;
/** What to call someone in a sentence. */
export const firstName = (p: Profile) => (p.role === 'organisation' ? p.displayName : p.displayName.split(' ')[0]!);
const list = (xs: string[]) => xs.map((x) => x.toLowerCase()).join(' and ');

/** A hello the member can send as it is, or change. It only says what KALA knows to be true. */
export function helloTo(me: Profile, them: ArtistCard): string {
  const shared = me.interests.filter((i) => them.interests.includes(i)).slice(0, 2), work = them.recentWorks[0];
  const near = me.showCity && me.city && me.city.toLowerCase() === them.city.toLowerCase();
  return [
    `Hi ${firstName(them)}, I’m ${me.displayName}.`,
    work && `I came across “${work.title}” on KALA.`,
    shared.length > 0 && `We both love ${list(shared)}.`,
    near && `I’m in ${me.city} too.`,
    me.stageRoles.includes('performer') ? 'I’d be happy to swap ideas.' : 'I’d like to see more of what you make.',
  ].filter(Boolean).join(' ').slice(0, NOTE);
}

/** For someone who has just told the artist what they saw. */
export function helloAfter(me: Profile, them: Profile, title: string, saw = ''): string {
  if (!saw) return `Hi ${firstName(them)}, I’m ${me.displayName}. “${title}” stayed with me. I’d like to hear more about how you made it.`.slice(0, NOTE);
  const start = `Hi ${firstName(them)}, I’m ${me.displayName}. In “${title}” I saw this: `, end = ' I’d like to hear more about how you made it.';
  const room = NOTE - start.length - end.length;
  return `${start}${saw.length > room ? `${saw.slice(0, room - 1).trimEnd()}…` : saw}${end}`.slice(0, NOTE);
}

/** Why a theatre fits, or null when nothing says it does. */
function theatreFit(me: Profile, t: TheatreCard): { points: number; why: string } | null {
  if (t.role || t.hidden || t.needsInvite) return null;
  if (t.partOf) return t.partOf.joined ? { points: 3, why: `A club inside ${t.partOf.name}` } : null;
  return me.city && t.city.toLowerCase() === me.city.toLowerCase() ? { points: 2, why: `In ${t.city}, like you` } : null;
}

/** Up to three, usually two people and one theatre or club. */
export function suggest(me: Profile, artists: ArtistCard[], theatres: TheatreCard[]): Suggestion[] {
  const people = artists.filter((a) => a.connection === 'none' && a.reasons.length > 0).map((person): Suggestion => ({
    kind: 'person', person, why: person.reasons[0]!, reason: person.recentWorks.length ? 'I like your work' : 'I’m interested in your creative community', hello: helloTo(me, person),
  }));
  const groups = theatres.flatMap((theatre) => { const fit = theatreFit(me, theatre); return fit ? [{ theatre, ...fit }] : []; })
    .sort((a, b) => b.points - a.points || b.theatre.memberCount - a.theatre.memberCount).map(({ theatre, why }): Suggestion => ({ kind: 'theatre', theatre, why }));
  const places = Math.min(groups.length, Math.max(1, 3 - people.length));
  return [...people.slice(0, 3 - places), ...groups.slice(0, places)];
}

/** Everyone a work is by, as words: "Kavya, Ravi and Lakshmi". The owner comes first. */
export function credit(w: { owner: Profile; makers: Profile[] }): string {
  const names = [w.owner, ...w.makers].map((p) => p.displayName);
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
