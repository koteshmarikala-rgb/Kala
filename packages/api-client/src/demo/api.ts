import { type EventCard,
  BADGES, KalaError, type Badge, type ChoiceKind, type Arrival, type ArtistCard, type GroupNumbers, type Happening, type LaunchNumbers, type Challenge, type ChallengeCard, type CollectionCard, type Collection, type CommentView, type Decision, type ReportReason, type ReportTarget, type StageRole, type Standing, type ConnectionState, type Feeling, type NotificationKind,
  type Message, type Place, type PlaceCard, type Profile, type ShowcaseCard, type TheatreCard, type Update, type Win, type WorkCard,
} from '@kala/types';
import {
  DAY, HOUR, LIMITS, REPORT_RULES, SEVERITY_ORDER, checkFile, dayNumber, diversify, groupNotifications, guideProgress, indiaDay, scoreArtist, scoreWork, suggest, type Taste,
} from '@kala/business-logic';
import { TERMS_VERSION, appealWords, challengeFields, check, collectionFields, commentBody, complaintFields, connectionRequest, decisionWords, eventFields, messageBody, newWork, onboarding, profileUpdate, placeFields, reportFields, showcaseFields, suspensionFields, theatreFields, updateFields, username, workFields } from '@kala/schemas';
import { PAGE_SIZE, type KalaApi, type Search, type WorkSearch } from '../contract';
import type { ActionRow, ConnectionRow, Data, MessageRow, ProfileRow, Store, WorkRow } from './store';
import { seed } from './seed';
import { drawArt } from './art';
import { toneUrl } from './audio';
import type { CLIPS } from './clips';

export interface DemoApi extends KalaApi {
  /** Demo only: act as any sample person, to try both sides of a conversation. */
  people(): Promise<Profile[]>;
  actAs(id: string): Promise<void>;
  reset(): Promise<void>;
}

/** Safari plays MP4 best, and some builds of Chromium only play WebM. */
const clipUrl = (c: (typeof CLIPS)[string]) => (globalThis.document?.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"') ? c.mp4 : c.webm);

const gone = () => new KalaError('not_available', 'This content isn’t available.');
const by = <T>(f: (x: T) => string | number) => (a: T, b: T) => (f(a) < f(b) ? 1 : f(a) > f(b) ? -1 : 0);

const rolesOf = (p: Pick<ProfileRow, 'stageRoles' | 'role'>): StageRole[] => p.stageRoles ?? [p.role === 'enthusiast' ? 'audience' : 'performer'];

/** The same counts as launch_numbers() in the database. */
function countLaunch(d: Data, now: number): LaunchNumbers {
  const today = dayNumber(indiaDay(now)), thisWeek = today - (new Date(today * DAY).getUTCDay() + 2) % 7; // Weeks start on Friday.
  const dayOf = (at: string) => dayNumber(indiaDay(at));
  const works = d.works.filter((w) => !w.hidden), entries = works.filter((w) => w.challengeId);
  const people = d.profiles.filter((p) => p.onboarded && !p.isAdmin).map((p) => {
    const at = Date.parse(p.termsAcceptedAt!), early = (x: string) => Date.parse(x) < at + 7 * DAY, mine = d.works.filter((w) => w.ownerId === p.id);
    const joined = dayOf(p.termsAcceptedAt!), visits = (d.visits[p.id] ?? []).map(dayNumber), own = new Set(d.collections.filter((c) => c.ownerId === p.id).map((c) => c.id));
    return {
      id: p.id, viewer: !rolesOf(p).includes('performer'), joined, visits, published: mine.some((w) => early(w.createdAt)), posted: mine.length > 0,
      joinedIn: d.likes.some((l) => l.a === p.id && early(l.at)) || d.follows.some((f) => f.a === p.id && early(f.at)) || d.comments.some((c) => c.authorId === p.id && early(c.createdAt)) || d.items.some((i) => own.has(i.collectionId) && early(i.at)),
      active: visits.some((v) => v > today - 7), entered: mine.some((w) => w.challengeId && now - Date.parse(w.createdAt) < 7 * DAY),
    };
  });
  const part = <T>(all: T[], yes: (x: T) => boolean) => ({ n: all.filter(yes).length, of: all.length });
  const group = (viewer: boolean): GroupNumbers => {
    const all = people.filter((p) => p.viewer === viewer), week = all.filter((p) => p.joined + 7 < today);
    return {
      joined: all.length, acted: part(week, (p) => p.published || (viewer && p.joinedIn)), back7: part(week, (p) => p.visits.some((v) => v > p.joined && v <= p.joined + 7)),
      back30: part(all.filter((p) => p.joined + 30 < today), (p) => p.visits.some((v) => v >= p.joined + 30)), entered: part(all.filter((p) => p.active), (p) => p.entered), posted: part(all, (p) => p.posted),
    };
  };
  return {
    creators: group(false), viewers: group(true), works: works.length,
    shared: part(people.filter((p) => d.arrivals[p.id]), (p) => d.arrivals[p.id] !== 'direct'), answered: part(entries, (e) => works.some((w) => w.interpretsId === e.id)),
    weeks: Array.from({ length: 8 }, (_, i) => {
      const start = thisWeek - 7 * i, during = (day: number) => day >= start && day < start + 7;
      return {
        start: new Date(start * DAY).toISOString().slice(0, 10), joined: people.filter((p) => during(p.joined)).length, active: people.filter((p) => p.visits.some(during)).length,
        entries: entries.filter((w) => during(dayOf(w.createdAt))).length, interpretations: works.filter((w) => w.interpretsId && during(dayOf(w.createdAt))).length,
      };
    }),
  };
}

export function createDemoApi(store: Store, now: () => number = Date.now): DemoApi {
  let d!: Data;
  let clips: typeof CLIPS;
  // The sample videos are loaded separately, so the live app never downloads them.
  const ready = Promise.all([store.load(), import('./clips')]).then(([saved, m]) => { d = saved ?? seed(now()); clips = m.CLIPS; });
  const urls = new Map<string, string>();

  const iso = () => new Date(now()).toISOString();
  const age = (at: string) => now() - Date.parse(at);
  const uid = () => crypto.randomUUID();

  // Every call waits for the data; every write saves afterwards.
  const read = <A extends unknown[], R>(f: (...a: A) => R) => async (...a: A): Promise<R> => { await ready; return f(...a); };
  const write = <A extends unknown[], R>(f: (...a: A) => R) => async (...a: A): Promise<R> => {
    await ready;
    const r = f(...a);
    await store.save(d);
    return r;
  };

  // ---- identity and visibility ----
  const meRow = () => d.profiles.find((p) => p.id === d.me) ?? null;
  /** Someone signed in, suspended or not. */
  const needAnyone = (): ProfileRow => {
    const p = meRow();
    if (!p) throw new KalaError('signed_out', 'Sign in to do that.');
    return p;
  };
  const need = (): ProfileRow => {
    const p = needAnyone();
    if (suspension(p.id)) throw new KalaError('not_allowed', 'Your account is suspended. Open KALA’s website to read why, and to reply.');
    return p;
  };
  const needAdmin = () => { const p = need(); if (!p.isAdmin) throw new KalaError('not_allowed', 'Only KALA moderators can do that.'); return p; };
  const blockedPair = (x: string, y: string) => d.blocks.some((b) => (b.a === x && b.b === y) || (b.a === y && b.b === x));
  /** What counts right now, a stop on posting included. */
  const limited = (id: string | null) => d.suspensions.find((s) => s.personId === id && !s.liftedAt && (!s.until || age(s.until) < 0)) ?? null;
  const suspension = (id: string | null) => { const s = limited(id); return s?.scope === 'everything' ? s : null; };
  const needPosting = () => {
    const p = need();
    if (limited(p.id)) throw new KalaError('not_allowed', 'You can look around, but you can’t post anything for now. Open Decisions in Settings on KALA’s website to read why, and to reply.');
    return p;
  };
  const canSee = (id: string) => (!d.me || !blockedPair(d.me, id)) && (id === d.me || !!meRow()?.isAdmin || !suspension(id));
  const person = (id: string) => d.profiles.find((p) => p.id === id);
  const seenPerson = (id: string) => { const p = person(id); if (!p || !p.onboarded || !canSee(id)) throw gone(); return p; };
  const roleIn = (theatre: string | null, who = d.me) => { const r = d.members.find((m) => m.b === theatre && m.a === who)?.role; return r === 'removed' || (who && suspension(who)) ? null : r ?? null; };
  /** Moderators run KALA's own challenges, and can step in at any theatre. */
  const directs = (theatre: string | null) => !!meRow()?.isAdmin || roleIn(theatre) === 'director';
  const canWatch = (id: string | null) => { const t = d.theatres.find((x) => x.id === id); return !id || directs(id) || (!!t && !t.hidden && (t.visibility === 'public' || !!roleIn(id))); };
  const forMe = (w: WorkRow) => w.ownerId === d.me || !!meRow()?.isAdmin || (canSee(w.ownerId) && (w.membersOnly ? !!roleIn(w.theatreId) : canWatch(w.theatreId)));
  const workVisible = (w: WorkRow) => forMe(w) && (!w.hidden || w.ownerId === d.me || !!meRow()?.isAdmin);
  const works = () => d.works.filter((w) => forMe(w) && !w.hidden);
  const seenWork = (id: string) => { const w = d.works.find((x) => x.id === id); if (!w || !workVisible(w)) throw gone(); return w; };
  const seenChallenge = (id: string) => { const c = d.challenges.find((x) => x.id === id); if (!c || (!directs(c.theatreId) && (age(c.startsAt) < 0 || !canWatch(c.theatreId)))) throw new KalaError('not_available', 'This challenge isn’t available.'); return c; };
  const ownWork = (id: string) => { const w = seenWork(id); if (w.ownerId !== need().id) throw new KalaError('not_allowed', 'Only the artist can change this work.'); return w; };
  const collectionVisible = (c: Collection) => (c.theatreId ? canWatch(c.theatreId) : c.ownerId === d.me || (c.isPublic && canSee(c.ownerId)));
  const edits = (c: Collection) => (c.theatreId ? directs(c.theatreId) || (c.ownerId === d.me && !!roleIn(c.theatreId)) : c.ownerId === d.me && !!d.me);
  const adds = (c: Collection) => edits(c) || (!!c.theatreId && !!roleIn(c.theatreId));
  const seenCollection = (id: string) => {
    const c = d.collections.find((x) => x.id === id);
    if (!c || !collectionVisible(c)) throw gone();
    return c;
  };
  const ownCollection = (id: string) => { const c = seenCollection(id); need(); if (!edits(c)) throw new KalaError('not_allowed', 'Only the person who made this collection can change it.'); return c; };
  const itemsOf = (id: string) => d.items.filter((i) => i.collectionId === id).sort((a, b) => a.position - b.position);

  // ---- views ----
  const url = (ref: string | null): string | null => {
    if (!ref) return null;
    const hit = urls.get(ref);
    if (hit) return hit;
    const [kind, name] = ref.split(':') as [string, string];
    const file = d.files[name];
    const made = kind === 'art' ? drawArt(name) : kind === 'tone' ? toneUrl(name) : kind === 'clip' ? clipUrl(clips[name]!) : kind === 'poster' ? clips[name]!.poster : file ? URL.createObjectURL(file) : null;
    if (made) urls.set(ref, made);
    return made;
  };
  const toProfile = ({ email: _email, avatar, ...p }: ProfileRow): Profile =>
    ({ ...p, stageRoles: rolesOf(p), city: p.showCity || p.id === d.me ? p.city : '', avatarUrl: url(avatar) });
  const toWork = (w: WorkRow, reason?: string): WorkCard => {
    const { media: _m, thumb, meaning, placeId, ...rest } = w, makers = d.makers.filter((m) => m.b === w.id && m.accepted && canSee(m.a)).map((m) => toProfile(person(m.a)!));
    const challenge = d.challenges.find((c) => c.id === w.challengeId), original = works().find((o) => o.id === w.interpretsId);
    const likes = d.likes.filter((l) => l.b === w.id && canSee(l.a));
    const mine = new Set(d.collections.filter((c) => c.ownerId === d.me && !c.theatreId).map((c) => c.id));
    return {
      ...rest, body: w.body.slice(0, 400), theatre: theatreRef(w.theatreId), challenge: challenge ? { id: challenge.id, title: challenge.title } : null,
      interprets: original ? { id: original.id, title: original.title, by: person(original.ownerId)!.displayName } : null, owner: toProfile(person(w.ownerId)!), makers, thumbUrl: url(thumb), likeCount: likes.length,
      wantsFeedback: !!w.wantsFeedback, hasMeaning: !!meaning, mood: moodOf(w.id), place: d.places.filter((p) => p.id === placeId && canWatch(p.theatreId)).map((p) => ({ id: p.id, name: p.name }))[0] ?? null, answered: answered(w.id),
      liked: likes.some((l) => l.a === d.me), feeling: likes.find((l) => l.a === d.me)?.feeling ?? null, collected: d.items.some((i) => i.workId === w.id && (mine.has(i.collectionId) || (!!d.me && i.by === d.me))), reason,
    };
  };
  const worksIn = (id: string) => itemsOf(id).map((i) => d.works.find((w) => w.id === i.workId)).filter((w): w is WorkRow => !!w && canSee(w.ownerId) && !w.hidden);
  const toCollection = (c: Collection, extra: Partial<CollectionCard> = {}): CollectionCard => {
    const inside = worksIn(c.id);
    return { ...c, owner: toProfile(person(c.ownerId)!), theatre: theatreRef(c.theatreId), canAdd: adds(c), canManage: edits(c), count: inside.length, covers: inside.map((w) => url(w.thumb)).filter((u): u is string => !!u).slice(0, 3), ...extra };
  };
  /** The clubs of a members-only theatre are only shown to its members, and to the club's own. */
  const findable = (t: Data['theatres'][number]) => directs(t.id) || (!t.hidden && (!t.partOf || canWatch(t.partOf) || !!roleIn(t.id)));
  const seenTheatre = (id: string) => { const t = d.theatres.find((x) => x.id === id); if (!t || !findable(t)) throw new KalaError('not_available', 'This theatre isn’t available.'); return t; };
  const runs = (theatre: string | null) => { need(); if (!directs(theatre)) throw new KalaError('not_allowed', theatre ? 'Only a director can do that.' : 'Only KALA moderators can do that.'); };
  const theatreRef = (id: string | null) => d.theatres.filter((t) => t.id === id && findable(t)).map((t) => ({ id: t.id, name: t.name }))[0] ?? null;
  const toTheatre = ({ star: _, partOf, ...t }: Data['theatres'][number]): TheatreCard => {
    const role = roleIn(t.id), home = d.theatres.find((x) => x.id === partOf && findable(x));
    return {
      ...t, partOf: home ? { id: home.id, name: home.name, joined: !!roleIn(home.id), needsInvite: home.needsInvite } : null, role, canManage: directs(t.id), canWatch: canWatch(t.id), memberCount: d.members.filter((m) => m.b === t.id && m.role !== 'removed').length, inviteCode: role || meRow()?.isAdmin ? t.inviteCode : null,
      covers: works().filter((w) => w.theatreId === t.id).sort((a, b) => Number(b.picked) - Number(a.picked) || by<WorkRow>((w) => w.createdAt)(a, b)).map((w) => url(w.thumb)).filter((u): u is string => !!u).slice(0, 3),
    };
  };
  const toUpdate = ({ theatreId, authorId, ...u }: Data['updates'][number]): Update => ({ ...u, author: toProfile(person(authorId)!), theatre: theatreRef(theatreId), canDelete: directs(theatreId) });
  const nameUsed = (name: string, partOf: string | null, id?: string) => d.theatres.some((t) => t.id !== id && (t.partOf ?? null) === partOf && t.name.toLowerCase() === name.toLowerCase());
  const sameName = (name: string, partOf: string | null, id?: string) => { if (nameUsed(name, partOf, id)) throw new KalaError('invalid', 'There’s already a theatre with that name.'); };
  /** A club that goes its own way may find its name taken. */
  const release = (t: Data['theatres'][number]) => { const plain = t.name; for (let n = 2; nameUsed(t.name, null, t.id); n++) t.name = `${plain.slice(0, 74)} (${n})`; t.partOf = null; };
  const entriesOf = (c: Challenge) => works().filter((w) => w.challengeId === c.id).sort((a, b) => Number(b.picked) - Number(a.picked) || by<WorkRow>((w) => w.createdAt)(a, b));
  /** Badges count only what everyone can see. */
  const badgesOf = (p: ProfileRow): Badge[] => {
    const open = d.works.filter((w) => !w.hidden && !w.membersOnly), byThem = open.filter((w) => w.ownerId === p.id);
    const seen = open.filter((w) => w.ownerId !== p.id && (d.likes.some((l) => l.a === p.id && l.b === w.id) || d.comments.some((c) => c.authorId === p.id && c.workId === w.id)));
    const earned: Record<Badge, boolean> = {
      founding: p.isFounding, front_row: seen.length >= 10, curator: d.collections.some((c) => c.ownerId === p.id && c.isPublic && d.items.filter((i) => i.collectionId === c.id && open.some((w) => w.id === i.workId)).length >= 5),
      interpreter: byThem.some((w) => w.interpretsId), debut: byThem.length > 0,
    };
    return (Object.keys(BADGES) as Badge[]).filter((b) => earned[b]);
  };
  /** Votes are taken until two days after the last day, so that late answers get a fair chance. */
  const votesClose = (c: Challenge) => Date.parse(c.endsAt) + 2 * DAY;
  /** The most voted for, once voting has closed. A tie is shared, and one vote alone isn't an audience. */
  const audienceChoice = (c: Challenge) => {
    if (votesClose(c) > now()) return [];
    const tally = d.works.filter((w) => w.challengeId === c.id && !w.hidden).map((w) => ({ workId: w.id, votes: d.votes.filter((v) => v.challengeId === c.id && v.b === w.id).length }));
    const most = Math.max(2, ...tally.map((t) => t.votes));
    return tally.filter((t) => t.votes === most);
  };
  const winsOf = (who?: string): Win[] => d.challenges.filter((c) => age(c.endsAt) >= 0 && canWatch(c.theatreId)).sort(by((c) => c.endsAt)).flatMap((c) => {
    const audience = audienceChoice(c);
    return entriesOf(c).filter((w) => !who || w.ownerId === who).map((w) => ({ work: toWork(w), challenge: { id: c.id, title: c.title }, picked: w.picked, votes: audience.find((a) => a.workId === w.id)?.votes ?? null }))
      .filter((w) => w.picked || w.votes !== null).sort(by((w) => w.votes ?? 0));
  }).slice(0, 12);
  const toChallenge = ({ exampleId, ...c }: Data['challenges'][number]): ChallengeCard => {
    const entries = entriesOf(c), example = entries.find((w) => w.id === exampleId);
    return {
      ...c, featured: !!c.featured, example: example ? toWork(example) : null, voting: age(c.startsAt) >= 0 && votesClose(c) > now(), votingEndsAt: new Date(votesClose(c)).toISOString(),
      voterCount: d.votes.filter((v) => v.challengeId === c.id).length, myVote: d.votes.find((v) => v.challengeId === c.id && v.a === d.me)?.b ?? null, state: age(c.startsAt) < 0 ? 'planned' : age(c.endsAt) < 0 ? 'open' : 'ended', entryCount: entries.length, entered: d.works.some((w) => w.challengeId === c.id && w.ownerId === d.me),
      theatre: theatreRef(c.theatreId), canEnter: !c.theatreId || c.openToAll || !!roleIn(c.theatreId), canManage: directs(c.theatreId),
      covers: entries.map((w) => url(w.thumb)).filter((u): u is string => !!u).slice(0, 3),
    };
  };
  /** What most people felt. The newest feeling settles a tie. */
  const moodOf = (workId: string) => {
    const all = d.likes.filter((l) => l.b === workId && l.feeling), n = (f: Feeling) => all.filter((l) => l.feeling === f).length;
    return [...all].sort((a, b) => n(b.feeling!) - n(a.feeling!) || b.at.localeCompare(a.at))[0]?.feeling ?? null;
  };
  /** Clubs share their theatre's places. */
  const grounds = (theatreId: string | null) => { const t = d.theatres.find((x) => x.id === theatreId); return t ? t.partOf ?? t.id : null; };
  const placedAt = (id: string) => works().filter((w) => w.placeId === id).sort(by((w) => w.createdAt));
  const toPlace = (p: Place, discipline?: string): PlaceCard => {
    const there = placedAt(p.id).filter((w) => !discipline || w.discipline === discipline);
    return { ...p, canManage: directs(p.theatreId), count: there.length, latest: there.slice(0, 4).map((w) => toWork(w)) };
  };
  const seenPlace = (id: string) => { const p = d.places.find((x) => x.id === id); if (!p || !canWatch(p.theatreId)) throw new KalaError('not_available', 'This place isn’t available.'); return p; };
  const checkPlace = (id: string | null | undefined, theatreId: string | null) => { if (id && !d.places.some((p) => p.id === id && p.theatreId === grounds(theatreId))) throw new KalaError('invalid', 'Choose a place in the theatre this work is shown in.'); };
  const answered = (workId: string) => d.comments.some((c) => c.isView && c.workId === workId && c.authorId === d.me) || d.likes.some((l) => l.a === d.me && l.b === workId && !!l.feeling);
  const makes = (workId: string, who = d.me) => d.makers.some((m) => m.a === who && m.b === workId && m.accepted);
  type Show = Data['showcases'][number];
  const showVisible = (s: Show) => canWatch(s.theatreId) && (age(s.opensAt) >= 0 || directs(s.theatreId));
  const seenShow = (id: string) => { const s = d.showcases.find((x) => x.id === id); if (!s || !showVisible(s)) throw new KalaError('not_available', 'This showcase isn’t available.'); return s; };
  const roomsIn = (s: Show) => s.rooms.flatMap((r) => { const w = works().find((x) => x.id === r.workId); return w ? [{ w, label: r.label }] : []; });
  const toShow = (s: Show): ShowcaseCard => {
    const rooms = roomsIn(s);
    return {
      id: s.id, title: s.title, statement: s.statement, opensAt: s.opensAt, closesAt: s.closesAt, state: age(s.opensAt) < 0 ? 'planned' : s.closesAt && age(s.closesAt) >= 0 ? 'past' : 'open',
      theatre: theatreRef(s.theatreId), canManage: directs(s.theatreId), count: rooms.length, covers: rooms.map((r) => url(r.w.thumb)).filter((u): u is string => !!u).slice(0, 3),
    };
  };
  /** Asks a connection to put their name on a work. */
  const askMaker = (w: WorkRow, id: string) => {
    if (w.ownerId !== need().id) throw new KalaError('not_allowed', 'Only the artist can change this work.');
    if (id === d.me) throw new KalaError('invalid', 'Your name is already on it.');
    if (stateWith(id) !== 'connected') throw new KalaError('not_allowed', 'Connect with them first, so they know who’s asking.');
    if (w.membersOnly && !roleIn(w.theatreId, id)) throw new KalaError('not_allowed', 'Only members of its theatre can see this work, and they aren’t one yet.');
    if (d.makers.some((m) => m.a === id && m.b === w.id)) return;
    if (d.makers.filter((m) => m.b === w.id).length >= 5) throw new KalaError('not_allowed', 'A work can carry six names at most.');
    d.makers.push({ a: id, b: w.id, at: iso(), accepted: false });
    notify(id, 'maker_request', { workId: w.id });
  };
  const startedChallenges = () => d.challenges.filter((c) => age(c.startsAt) >= 0 && canWatch(c.theatreId)).map(toChallenge).sort((a, b) => a.endsAt.localeCompare(b.endsAt));
  const openCollections = () => d.collections.filter((c) => c.isPublic && collectionVisible(c));

  const expired = (c: ConnectionRow) => c.status === 'pending' && age(c.createdAt) > LIMITS.requestExpiryDays * DAY;
  const link = (x: string, y: string) => d.connections.find((c) => !expired(c) && c.status !== 'declined' && ((c.from === x && c.to === y) || (c.from === y && c.to === x)));
  // Declines are private: to the sender, a declined request looks pending until it would have expired.
  const looksPending = (c: ConnectionRow) => c.status === 'pending' || (c.status === 'declined' && !c.withdrawn && age(c.createdAt) < LIMITS.requestExpiryDays * DAY);
  const stateWith = (id: string): ConnectionState => {
    if (d.connections.some((c) => c.from === d.me && c.to === id && c.status === 'declined' && looksPending(c))) return 'outgoing';
    const c = d.me ? link(d.me, id) : undefined;
    return !c ? 'none' : c.status === 'accepted' ? 'connected' : c.from === d.me ? 'outgoing' : 'incoming';
  };
  const connectedTo = (id: string) => d.connections.filter((c) => c.status === 'accepted' && (c.from === id || c.to === id)).map((c) => (c.from === id ? c.to : c.from)).filter(canSee);
  const between = (x: string, y: string) => d.messages.filter((m) => (m.from === x && m.to === y) || (m.from === y && m.to === x)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const toMessage = (m: MessageRow): Message => ({ id: m.id, mine: m.from === d.me, body: m.body, createdAt: m.createdAt });
  const follows = (x: string | null, y: string) => d.follows.some((f) => f.a === x && f.b === y);

  // ---- ranking ----
  const tasteOf = (p: ProfileRow): Taste => {
    const collected = new Map<string, number>();
    for (const c of d.collections) if (c.isPublic || p.id === d.me)
      itemsOf(c.id).forEach((i, rank) => (c.theatreId ? i.by : c.ownerId) === p.id && collected.set(i.workId, Math.min(rank, collected.get(i.workId) ?? 99)));
    const engaged = new Set([...collected.keys(), ...d.likes.filter((l) => l.a === p.id).map((l) => l.b), ...d.comments.filter((c) => c.authorId === p.id).map((c) => c.workId),
      ...d.works.flatMap((w) => (w.ownerId === p.id && w.interpretsId ? [w.interpretsId] : []))]);
    const engagedTags = new Set<string>(), tags = new Set<string>();
    for (const w of d.works) {
      if (engaged.has(w.id)) w.tags.forEach((t) => { engagedTags.add(t); tags.add(t); });
      if (w.ownerId === p.id) w.tags.forEach((t) => tags.add(t));
    }
    return { profile: p.showCity ? p : { ...p, city: '' }, collected, tags, engagedTags };
  };
  const toArtist = (p: ProfileRow, mine: Taste | null): ArtistCard => {
    const theirs = works().filter((w) => w.ownerId === p.id).sort(by((w) => w.createdAt));
    const s = mine && p.id !== d.me ? scoreArtist(mine, tasteOf(p), new Set(theirs.map((w) => w.id)), p.isFounding) : { score: 0, reasons: [] };
    return {
      ...toProfile(p), followerCount: d.follows.filter((f) => f.b === p.id && canSee(f.a)).length, following: follows(d.me, p.id),
      connection: stateWith(p.id), ...s, recentWorks: theirs.slice(0, 3).map((w) => toWork(w)),
    };
  };
  const myTaste = () => { const p = meRow(); return p?.onboarded ? tasteOf(p) : null; };
  const engagement = (workId: string, days: number) =>
    d.likes.filter((l) => l.b === workId && age(l.at) < days * DAY).length + 2 * d.items.filter((i) => i.workId === workId && age(i.at) < days * DAY).length;
  const matches = (q: string, ...fields: string[]) => fields.some((f) => f.toLocaleLowerCase().includes(q));
  const query = (s: Search) => (s.q ?? '').trim().toLocaleLowerCase();
  const publicCity = (p?: ProfileRow) => (p?.showCity ? p.city : '');

  // Something just followed or collected stays on screen for a while, so lists don't shift under someone's finger.
  const SETTLE = HOUR;
  const recommendedArtists = () => {
    const taste = myTaste();
    const skip = new Set(d.dismissed.filter((x) => x.a === d.me).map((x) => x.b));
    const cards = d.profiles.filter((p) => p.onboarded && p.id !== d.me && canSee(p.id) && !p.isAdmin && !skip.has(p.id) && !d.follows.some((f) => f.a === d.me && f.b === p.id && age(f.at) > SETTLE) && stateWith(p.id) !== 'connected')
      .map((p) => toArtist(p, taste)).sort(by((a) => a.score));
    return diversify(cards, (a) => a.disciplines[0]);
  };
  const recommendedWorks = () => {
    const taste = myTaste();
    const all = works().filter((w) => w.ownerId !== d.me);
    if (!taste) return all.sort(by((w) => w.createdAt)).map((w) => toWork(w));
    const nearby = new Set<string>();
    for (const c of openCollections()) {
      const ids = itemsOf(c.id).map((i) => i.workId);
      if (c.ownerId !== d.me && ids.some((id) => taste.collected.has(id))) ids.forEach((id) => nearby.add(id));
    }
    const skip = new Set(d.dismissed.filter((x) => x.a === d.me).map((x) => x.b));
    const mine = new Set(d.collections.filter((c) => c.ownerId === d.me).map((c) => c.id));
    const settled = new Set(d.items.filter((i) => mine.has(i.collectionId) && age(i.at) > SETTLE).map((i) => i.workId));
    const ranked = all.filter((w) => !settled.has(w.id) && !skip.has(w.ownerId)).map((w) => {
      const o = person(w.ownerId)!;
      return { w, ...scoreWork(taste, w, {
        ownerCity: publicCity(o), ownerName: o.displayName, nearMyCollections: nearby, now: now(), recentEngagement: engagement(w.id, 7),
        relationship: stateWith(o.id) === 'connected' ? 'connected' : follows(d.me, o.id) ? 'following' : null,
      }) };
    }).sort(by((x) => x.score));
    return diversify(ranked, (x) => x.w.discipline).map((x) => toWork(x.w, x.reason));
  };
  const recommendedCollections = () => {
    const taste = myTaste();
    return openCollections().filter((c) => c.ownerId !== d.me && worksIn(c.id).length).map((c) => {
      const inside = worksIn(c.id);
      const common = taste ? inside.filter((w) => taste.collected.has(w.id)).length : 0;
      const tags = taste ? inside.filter((w) => w.tags.some((t) => taste.tags.has(t) || taste.profile.interests.some((i) => i.toLowerCase() === t))).length : 0;
      const reason = common ? `${common} ${common === 1 ? 'work' : 'works'} in common with yours` : tags ? 'Close to what you love' : c.featured ? 'Featured by KALA' : undefined;
      return { score: common * 3 + tags / Math.max(1, inside.length) + (c.featured ? 0.5 : 0), card: toCollection(c, { reason }) };
    }).sort(by((x) => x.score)).map((x) => x.card);
  };

  // ---- side effects ----
  /** A theatre's collection is as open as the theatre is. */
  const followTheatres = () => { for (const c of d.collections) if (c.theatreId) c.isPublic = d.theatres.find((t) => t.id === c.theatreId)?.visibility === 'public'; };
  const notify = (userId: string, kind: NotificationKind, extra: { workId?: string; text?: string; system?: boolean } = {}) => {
    const actorId = extra.system ? null : d.me;
    if (userId === d.me && !extra.system) return;
    if (person(userId)?.mutedNotifications.includes(kind)) return;
    const same = ['follow', 'like', 'collect'].includes(kind) && d.notifications.some((n) => n.userId === userId && n.kind === kind && n.actorId === actorId && n.workId === (extra.workId ?? null));
    if (!same) d.notifications.push({ id: uid(), userId, kind, actorId, workId: extra.workId ?? null, text: extra.text ?? null, createdAt: iso(), read: false });
  };
  const limit = (count: number, max: number, what: string) => { if (count >= max) throw new KalaError('rate_limited', `You’ve reached the limit for ${what}. Try again later.`); };
  const removeWork = (id: string) => {
    const w = d.works.find((x) => x.id === id);
    for (const ref of [w?.media, w?.thumb]) if (ref?.startsWith('file:')) {
      const u = urls.get(ref); if (u) URL.revokeObjectURL(u);
      urls.delete(ref); delete d.files[ref.slice(5)];
    }
    d.works = d.works.filter((x) => x.id !== id);
    d.votes = d.votes.filter((v) => v.b !== id);
    d.spotlight = d.spotlight.filter((s) => s.b !== id);
    d.makers = d.makers.filter((m) => m.b !== id);
    for (const s of d.showcases) s.rooms = s.rooms.filter((r) => r.workId !== id);
    for (const x of d.works) if (x.interpretsId === id) x.interpretsId = null;
    d.items = d.items.filter((i) => i.workId !== id);
    d.likes = d.likes.filter((l) => l.b !== id);
    d.comments = d.comments.filter((c) => c.workId !== id);
    d.notifications = d.notifications.filter((n) => n.workId !== id);
    d.reports = d.reports.filter((r) => r.targetId !== id);
  };
  const removeChallenges = (ids: Set<string>) => { d.challenges = d.challenges.filter((c) => !ids.has(c.id)); d.votes = d.votes.filter((v) => !ids.has(v.challengeId)); for (const w of d.works) if (w.challengeId && ids.has(w.challengeId)) w.challengeId = null; };
  const toggle = <T extends { a: string; b: string; at: string }>(rows: T[], b: string, on: boolean): T[] => {
    const a = need().id, rest = rows.filter((r) => !(r.a === a && r.b === b));
    return on ? [...rest, { a, b, at: iso() } as T] : rest;
  };
  const ahead = new Map<string, { file: Blob; thumb: Blob | null }>(); // Sent, but not part of a work yet.
  const putFile = (f: Blob) => { const id = uid(); d.files[id] = f; return `file:${id}`; };
  const notSelf = (id: string) => { if (id === need().id) throw new KalaError('not_allowed', 'You can’t do that with your own profile.'); return seenPerson(id); };
  const addItem = (collectionId: string, workId: string) => {
    if (d.items.some((i) => i.collectionId === collectionId && i.workId === workId)) return;
    const w = seenWork(workId), c = d.collections.find((x) => x.id === collectionId)!;
    if (c.theatreId && w.membersOnly && w.theatreId !== c.theatreId) throw new KalaError('not_allowed', 'That work is only for the members of its own theatre, so it can’t be collected here.');
    d.items.push({ by: need().id, collectionId, workId, position: Math.max(-1, ...itemsOf(collectionId).map((i) => i.position)) + 1, at: iso() });
    // A private collection stays private: its owner's choice isn't announced.
    if (c.isPublic || roleIn(c.theatreId, w.ownerId)) notify(w.ownerId, 'collect', { workId });
  };

  const paged = <T,>(s: Search, all: () => T[]) => (s.page === undefined ? all() : all().slice(s.page * PAGE_SIZE, (s.page + 1) * PAGE_SIZE));
  const signInAs = (e: string, name = '') => {
    let p = d.profiles.find((x) => x.email === e);
    if (!p) {
      p = {
        id: uid(), email: e, username: '', displayName: name, role: 'artist', bio: '', city: '', showCity: true, showTheatres: false, link: '', disciplines: [], interests: [],
        avatar: null, isFounding: false, isAdmin: false, onboarded: false, termsAcceptedAt: null, termsVersion: null, mutedNotifications: [], createdAt: iso(),
      };
      d.profiles.push(p);
    }
    d.me = p.id;
    return 'signed_in' as const;
  };

  // ---- moderation ----
  const tellModerators = (text: string) => { for (const p of d.profiles.filter((x) => x.isAdmin)) d.notifications.push({ id: uid(), userId: p.id, kind: 'report_outcome', actorId: null, workId: null, text, createdAt: iso(), read: false }); };
  const logged = (moderatorId: string | null, action: ActionRow['action'], targetType: ActionRow['targetType'], targetId: string, ownerId: string | null, subject: string, reason: string, note = '') => { d.actions.push({ id: uid(), moderatorId, action, targetType, targetId, ownerId, subject, reason, note, createdAt: iso() }); };
  /** One decision settles every open report about the same thing. */
  const settle = (targetId: string, upheld: boolean, text: string) => {
    for (const x of d.reports.filter((r) => r.targetId === targetId && r.status === 'open')) {
      Object.assign(x, { status: upheld ? 'actioned' : 'dismissed', resolvedBy: d.me, resolvedAt: iso() });
      notify(x.reporterId, 'report_outcome', { system: true, text });
    }
  };
  const strikes = (id: string, why?: ReportReason) => d.actions.filter((a) => a.ownerId === id && a.action === 'hide' && age(a.createdAt) < 365 * DAY && (!why || a.reason === why) && !d.appeals.some((x) => x.actionId === a.id && x.restored)).length;
  const wrongReports = (id: string) => d.reports.filter((r) => r.reporterId === id && r.status === 'dismissed' && ['child_safety', 'sexual'].includes(r.reason) && age(r.createdAt) < 365 * DAY).length;
  /** Suspensions for good that still need a second moderator. */
  const waiting = () => d.suspensions.filter((s) => s.forGood && !s.approvedBy && !s.liftedAt && age(s.until!) < 0);
  const answerable = (a: ActionRow) => ['hide', 'suspend', 'suspend_for_good', 'restrict'].includes(a.action) && age(a.createdAt) < 180 * DAY;
  /** Whoever took the decision, or agreed to it, can never decide the appeal. */
  const mayReview = (m: ActionRow) => {
    return ![m.moderatorId, m.targetType === 'profile' ? suspension(m.targetId)?.approvedBy : null].includes(d.me);
  };
  const standingOf = (id: string): Standing => {
    const s = limited(id);
    return {
      suspension: s && { scope: s.scope, reason: s.reason, note: s.note, since: s.since, until: s.until },
      decisions: d.actions.filter((a) => a.ownerId === id && answerable(a)).reverse().map((a) => {
        const x = d.appeals.find((y) => y.actionId === a.id);
        return { id: a.id, action: a.action as Decision['action'], targetType: a.targetType as ReportTarget, subject: a.subject, reason: a.reason as ReportReason, createdAt: a.createdAt, appeal: x ? { statement: x.statement, createdAt: x.createdAt, decidedAt: x.decidedAt, restored: x.restored, answer: x.answer } : null };
      }),
    };
  };

  return {
    session: read(() => { const p = meRow(); return p && { ...toProfile(p), suspended: !!suspension(p.id), countUse: d.choices.filter((c) => c.userId === p.id && c.kind === 'usage').at(-1)?.agreed ?? false }; }),
    googleReady: async () => true,
    // A made-up person from "Google", so the demo shows the same steps.
    signInWithGoogle: write(() => signInAs('you@gmail.example', 'Your Name')),
    setChoice: write((kind: ChoiceKind, agreed: boolean, wording: string) => { d.choices.push({ userId: needAnyone().id, kind, agreed, wording, at: iso() }); }),
    recordUse: write((events: Record<string, number>) => { for (const [k, n] of Object.entries(events)) d.use[k] = (d.use[k] ?? 0) + n; }),
    recordError: async () => {},
    signIn: write((email: string) => {
      const e = email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(e)) throw new KalaError('invalid', 'Enter a full email address.');
      return signInAs(e);
    }),
    onSessionChange: () => () => {},
    signOut: write(() => { d.me = null; }),
    usernameAvailable: read((name: string) => username.safeParse(name).success && !d.profiles.some((p) => p.username === name && p.id !== d.me)),
    completeOnboarding: write((input) => {
      const p = need(), { adult: _a, terms: _t, ...f } = check(onboarding, input);
      if (d.profiles.some((x) => x.username === f.username && x.id !== p.id)) throw new KalaError('username_taken', 'That username was just taken. Choose another.');
      Object.assign(p, f, { onboarded: true, termsAcceptedAt: iso(), termsVersion: TERMS_VERSION });
      return toProfile(p);
    }),
    recordVisit: write(() => { const id = need().id, day = indiaDay(now()), mine = (d.visits[id] ??= []); if (!mine.includes(day)) mine.push(day); }),
    recordArrival: write((via: Arrival) => { d.arrivals[need().id] ??= via; }),
    updateProfile: write((patch) => { Object.assign(need(), check(profileUpdate, patch)); }),
    setPinned: write((id: string, on: boolean) => {
      const me = need().id;
      if (on && seenWork(id).hidden) throw gone();
      const shown = d.spotlight.filter((s) => s.a === me && s.b !== id && works().some((w) => w.id === s.b));
      if (on && shown.length >= 3) throw new KalaError('not_allowed', 'Your spotlight holds three works. Unpin one first.');
      d.spotlight = toggle(d.spotlight, id, on);
    }),
    mySpotlight: read(() => d.spotlight.filter((s) => s.a === d.me).map((s) => s.b)),
    setAvatar: write((image: Blob | null) => {
      if (image && checkFile(image) !== 'image') throw new KalaError('invalid', 'Choose an image for your photo.');
      const p = need();
      if (p.avatar?.startsWith('file:')) delete d.files[p.avatar.slice(5)];
      p.avatar = image && putFile(image);
    }),
    setNotificationMuted: write((kind: NotificationKind, muted: boolean) => {
      const p = need();
      p.mutedNotifications = [...p.mutedNotifications.filter((k) => k !== kind), ...(muted ? [kind] : [])];
    }),
    exportData: read(() => {
      const p = needAnyone(), { avatar: _a, ...profile } = p;
      return JSON.stringify({
        exportedAt: iso(), profile,
        works: d.works.filter((w) => w.ownerId === p.id).map(({ media: _m, thumb: _t, ...w }) => w),
        collections: d.collections.filter((c) => c.ownerId === p.id).map((c) => ({ ...c, works: itemsOf(c.id).map((i) => d.works.find((w) => w.id === i.workId)?.title) })),
        theatres: d.theatres.filter((t) => roleIn(t.id)).map((t) => t.name),
        comments: d.comments.filter((c) => c.authorId === p.id),
        messagesSent: d.messages.filter((m) => m.from === p.id).map((m) => ({ to: person(m.to)?.username, body: m.body, sentAt: m.createdAt })),
        updates: d.updates.filter((u) => u.authorId === p.id).map((u) => ({ body: u.body, link: u.link, postedAt: u.createdAt })),
        spotlight: d.spotlight.filter((s) => s.a === p.id).map((s) => d.works.find((w) => w.id === s.b)?.title),
        places: d.works.filter((w) => w.ownerId === p.id && w.placeId).map((w) => ({ work: w.title, place: d.places.find((x) => x.id === w.placeId)?.name })),
        madeTogether: d.makers.filter((m) => m.a === p.id && m.accepted).map((m) => d.works.find((w) => w.id === m.b)?.title),
        feelings: d.likes.filter((l) => l.a === p.id).map((l) => ({ work: d.works.find((w) => w.id === l.b)?.title, feeling: l.feeling ?? null, at: l.at })),
        votes: d.votes.filter((v) => v.a === p.id).map((v) => ({ challenge: d.challenges.find((c) => c.id === v.challengeId)?.title, work: d.works.find((w) => w.id === v.b)?.title, votedAt: v.at })),
        eventsAdded: d.events.filter((e) => e.by === p.id).map((e) => ({ title: e.title, about: e.about, place: e.place, startsAt: e.startsAt })),
        eventsGoing: d.goers.filter((g) => g.a === p.id).map((g) => ({ title: d.events.find((e) => e.id === g.b)?.title, at: g.at })),
        decisions: standingOf(p.id), complaints: d.complaints.filter((c) => c.email.toLowerCase() === p.email).map((c) => ({ number: c.number, details: c.details, sentAt: c.createdAt, answer: c.answer })),
        daysVisited: d.visits[p.id] ?? [], arrivedFrom: d.arrivals[p.id] ?? null,
      }, null, 2);
    }),
    deleteAccount: write(() => {
      const id = needAnyone().id;
      d.works.filter((w) => w.ownerId === id).forEach((w) => removeWork(w.id));
      // A theatre's collection carries on without whoever started it.
      for (const c of d.collections) if (c.ownerId === id && c.theatreId) c.ownerId = d.members.filter((m) => m.b === c.theatreId && m.a !== id && m.role !== 'removed').sort((a, b) => a.role.localeCompare(b.role))[0]?.a ?? id;
      for (const i of d.items) if (i.by === id) delete i.by;
      const mine = new Set(d.collections.filter((c) => c.ownerId === id).map((c) => c.id));
      const comments = new Set(d.comments.filter((c) => c.authorId === id).map((c) => c.id));
      const avatar = person(id)?.avatar;
      if (avatar?.startsWith('file:')) delete d.files[avatar.slice(5)];
      const without = (rows: { a: string; b: string; at: string }[]) => rows.filter((r) => r.a !== id && r.b !== id);
      delete d.visits[id]; delete d.arrivals[id];
      Object.assign(d, {
        me: null,
        collections: d.collections.filter((c) => !mine.has(c.id)), items: d.items.filter((i) => !mine.has(i.collectionId)),
        comments: d.comments.filter((c) => !comments.has(c.id) && !(c.parentId && comments.has(c.parentId))),
        makers: d.makers.filter((m) => m.a !== id), likes: without(d.likes), votes: d.votes.filter((v) => v.a !== id), spotlight: d.spotlight.filter((s) => s.a !== id), members: d.members.filter((m) => m.a !== id), follows: without(d.follows), blocks: without(d.blocks), dismissed: without(d.dismissed),
        connections: d.connections.filter((c) => c.from !== id && c.to !== id),
        messages: d.messages.filter((m) => m.from !== id && m.to !== id),
        notifications: d.notifications.filter((n) => n.userId !== id && n.actorId !== id), updates: d.updates.filter((u) => u.authorId !== id), goers: d.goers.filter((g) => g.a !== id),
        reports: d.reports.filter((r) => r.reporterId !== id && r.ownerId !== id), suspensions: d.suspensions.filter((s) => s.personId !== id), choices: d.choices.filter((c) => c.userId !== id), appeals: d.appeals.filter((a) => a.personId !== id),
        profiles: d.profiles.filter((p) => p.id !== id),
      } satisfies Partial<Data>);
    }),

    featured: read(() => ({
      works: works().filter((w) => w.thumb && w.media?.startsWith('art:')).map((w) => toWork(w)),
      collections: openCollections().filter((c) => c.featured).map((c) => toCollection(c)),
    })),
    home: read(() => {
      need();
      const taste = myTaste();
      const mine = new Set([...d.follows.filter((f) => f.a === d.me).map((f) => f.b), ...connectedTo(d.me!)]);
      const all = works().filter((w) => w.ownerId !== d.me);
      const early = (w: WorkRow) => age(w.createdAt) < LIMITS.newArtistDays * DAY
        && d.works.filter((x) => x.ownerId === w.ownerId && x.createdAt < w.createdAt).length < LIMITS.newArtistWorks;
      return {
        challenges: startedChallenges().filter((c) => c.state === 'open' && (!c.theatreId || !!roleIn(c.theatreId))),
        theatres: d.theatres.filter((t) => roleIn(t.id) && !t.hidden).map(toTheatre),
        fromTheatres: all.filter((w) => roleIn(w.theatreId)).sort(by((w) => w.createdAt)).slice(0, 9).map((w) => toWork(w)),
        interpretations: all.filter((w) => w.interpretsId).sort(by((w) => w.createdAt)).flatMap((w) => {
          const original = works().find((o) => o.id === w.interpretsId);
          return original ? [{ original: toWork(original), answer: toWork(w) }] : [];
        }).slice(0, 4),
        forYou: recommendedWorks().slice(0, 9),
        artists: taste ? recommendedArtists().slice(0, 6) : [],
        following: all.filter((w) => mine.has(w.ownerId)).sort(by((w) => w.createdAt)).slice(0, 6).map((w) => toWork(w)),
        collections: recommendedCollections().slice(0, 4),
        newArtists: all.filter(early).sort(by((w) => w.createdAt)).slice(0, 6).map((w) => toWork(w)),
        trending: all.map((w) => ({ w, n: engagement(w.id, 7) })).filter((x) => x.n > 0).sort(by((x) => x.n)).slice(0, 6).map((x) => toWork(x.w)),
      };
    }),
    happenings: read(() => {
      const me = need(), city = me.city.trim(), here = (c?: string) => !!city && c?.trim().toLowerCase() === city.toLowerCase();
      const posts = d.updates.filter((u) => age(u.createdAt) < 30 * DAY && (!u.theatreId || (roleIn(u.theatreId) && canWatch(u.theatreId))) && canSee(u.authorId)).sort(by((u) => u.createdAt));
      const recent = works().filter((w) => age(w.createdAt) < 14 * DAY), cityOf = (id: string | null) => d.theatres.find((t) => t.id === id)?.city;
      const make = (kind: Happening['kind'], at: string, id: string, x: { person?: string; theatre?: string | null; work?: WorkRow; challenge?: Challenge }): Happening => ({
        id: `${kind}:${id}:${x.theatre ?? ''}`, kind, at, person: x.person ? toProfile(person(x.person)!) : null, theatre: theatreRef(x.theatre ?? null), work: x.work ? toWork(x.work) : null, challenge: x.challenge ? { id: x.challenge.id, title: x.challenge.title } : null,
      });
      const ofWork = (w: WorkRow) => make(w.interpretsId ? 'interpretation' : 'work', w.createdAt, w.id, { person: w.ownerId, theatre: w.theatreId, work: w });
      const begun = d.challenges.filter((c) => c.theatreId && age(c.startsAt) >= 0 && age(c.startsAt) < 14 * DAY && canWatch(c.theatreId));
      const ofChallenge = (c: Challenge) => make('challenge', c.startsAt, c.id, { theatre: c.theatreId, challenge: c });
      const latest = (xs: Happening[]) => xs.sort(by((x) => x.at)).slice(0, 8);
      const week = (at: string) => age(at) < 7 * DAY;
      const touched = works().filter((w) => week(w.createdAt) || d.likes.some((l) => l.b === w.id && week(l.at)) || d.items.some((i) => i.workId === w.id && week(i.at)));
      const tags = new Map<string, number>();
      for (const w of touched) for (const t of w.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
      const busy = d.theatres.filter((t) => !t.hidden).map((t) => ({ t, n: recent.filter((w) => w.theatreId === t.id && week(w.createdAt)).length + d.members.filter((m) => m.b === t.id && m.role !== 'removed' && week(m.at)).length })).filter((x) => x.n);
      return {
        updates: posts.filter((u) => u.kind === 'update').slice(0, 5).map(toUpdate), news: posts.filter((u) => u.kind === 'news').slice(0, 5).map(toUpdate), city,
        activity: latest([...recent.filter((w) => w.ownerId !== me.id && roleIn(w.theatreId)).map(ofWork), ...begun.filter((c) => roleIn(c.theatreId)).map(ofChallenge),
          ...d.members.filter((m) => roleIn(m.b) && m.a !== me.id && m.role !== 'removed' && canSee(m.a) && age(m.at) < 14 * DAY).map((m) => make('joined', m.at, m.a, { person: m.a, theatre: m.b }))]),
        around: latest([...recent.filter((w) => w.ownerId !== me.id && !roleIn(w.theatreId) && (here(cityOf(w.theatreId)) || here(publicCity(person(w.ownerId))))).map(ofWork), ...begun.filter((c) => !roleIn(c.theatreId) && here(cityOf(c.theatreId))).map(ofChallenge),
          ...d.theatres.filter((t) => !t.hidden && !roleIn(t.id) && here(t.city) && age(t.createdAt) < 30 * DAY).map((t) => make('theatre', t.createdAt, t.id, { theatre: t.id }))]),
        tags: [...tags].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([tag, count]) => ({ tag, count })),
        busyTheatres: busy.sort(by((x) => x.n)).slice(0, 3).map((x) => toTheatre(x.t)),
      };
    }),
    updates: read((id?: string) => d.updates.filter((u) => u.theatreId === (id ?? null) && canWatch(u.theatreId) && canSee(u.authorId)).sort(by((u) => u.createdAt)).slice(0, 40).map(toUpdate)),
    postUpdate: write((input, id?: string) => {
      const p = needPosting(), f = check(updateFields, input);
      runs(id ?? null);
      if (f.kind === 'news' && id) throw new KalaError('invalid', 'Please check what you entered.');
      limit(d.updates.filter((u) => u.authorId === p.id && age(u.createdAt) < DAY).length, LIMITS.updatesPerDay, 'posts today');
      d.updates.push({ id: uid(), theatreId: id ?? null, authorId: p.id, ...f, createdAt: iso() });
    }),
    events: read((id?: string) => {
      const inside = (t: string) => t === id || d.theatres.find((x) => x.id === t)?.partOf === id, goes = (e: string) => d.goers.some((g) => g.b === e && g.a === d.me);
      return d.events.filter((e) => (!id || inside(e.theatreId)) && canWatch(e.theatreId) && age(e.startsAt) < 3 * HOUR && (!e.calledOff || directs(e.theatreId) || goes(e.id)))
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 60).map(({ theatreId, by: _by, ...e }): EventCard => {
          const t = d.theatres.find((x) => x.id === theatreId)!;
          return { ...e, theatre: { id: t.id, name: t.name }, membersOnly: t.visibility === 'members', goingCount: d.goers.filter((g) => g.b === e.id).length, going: goes(e.id), canManage: directs(theatreId) };
        });
    }),
    saveEvent: write((theatreId: string, input, id?: string) => {
      const p = id ? need() : needPosting(), f = check(eventFields, input);
      runs(seenTheatre(theatreId).id);
      if (id) {
        const e = d.events.find((x) => x.id === id && x.theatreId === theatreId);
        if (!e) throw new KalaError('not_available', 'This event isn’t available.');
        Object.assign(e, f);
        return id;
      }
      const made = uid();
      d.events.push({ id: made, theatreId, by: p.id, ...f, calledOff: false });
      return made;
    }),
    callOffEvent: write((id: string, off: boolean) => { const e = d.events.find((x) => x.id === id); if (!e) throw new KalaError('not_available', 'This event isn’t available.'); runs(e.theatreId); e.calledOff = off; }),
    setGoing: write((id: string, on: boolean) => {
      const p = need(), e = d.events.find((x) => x.id === id);
      d.goers = d.goers.filter((g) => !(g.a === p.id && g.b === id));
      if (!on) return;
      if (!e || e.calledOff || !canWatch(e.theatreId)) throw new KalaError('not_available', 'This event isn’t available.');
      d.goers.push({ a: p.id, b: id, at: iso() });
    }),
    deleteUpdate: write((id: string) => { const u = d.updates.find((x) => x.id === id); if (u) { runs(u.theatreId); d.updates = d.updates.filter((x) => x !== u); } }),
    cities: read(() => [...new Set(d.profiles.filter((p) => p.onboarded && canSee(p.id)).map(publicCity).filter(Boolean))].sort()),
    discoverArtists: read((s: Search) => paged(s, () => {
      const q = query(s), taste = myTaste();
      const list = q
        ? d.profiles.filter((p) => p.onboarded && p.id !== d.me && canSee(p.id) && matches(q.replace(/^[@#]/, ''), p.displayName, p.username, ...p.disciplines, ...p.interests)).map((p) => toArtist(p, taste))
        : recommendedArtists();
      return list.filter((a) => (!s.discipline || a.disciplines.includes(s.discipline as never)) && (!s.city || a.city === s.city));
    })),
    discoverWorks: read((s: WorkSearch) => paged(s, () => {
      const q = query(s);
      return recommendedWorks().concat(q ? works().filter((w) => w.ownerId === d.me || myTaste()?.collected.has(w.id)).map((w) => toWork(w)) : []).filter((w, i, all) =>
        all.findIndex((x) => x.id === w.id) === i
        && (!q || (q.startsWith('#') ? w.tags.some((t) => t.startsWith(q.slice(1))) : matches(q, w.title, w.owner.displayName, ...w.tags)))
        && (!s.discipline || w.discipline === s.discipline) && (!s.city || w.owner.city === s.city) && (!s.mood || (w.mood ?? 'new') === s.mood));
    })),
    discoverCollections: read((s: Search) => paged(s, () => {
      const q = query(s).replace(/^#/, '');
      return recommendedCollections().filter((c) => (!q || matches(q, c.title, c.description, c.owner.displayName))
        && (!s.discipline || worksIn(c.id).some((w) => w.discipline === s.discipline)) && (!s.city || c.owner.city === s.city));
    })),
    notInterested: write((id: string) => { notSelf(id); d.dismissed = toggle(d.dismissed, id, true); }),

    videos: read(() => works().filter((w) => w.mediaKind === 'video').sort(by((w) => w.createdAt)).map((w) => ({ ...toWork(w), mediaUrl: url(w.media)! }))),
    suggestions: read(() => { const me = toProfile(need()); return suggest(me, recommendedArtists(), d.theatres.filter(findable).map(toTheatre)); }),
    work: read((id: string) => {
      const w = seenWork(id);
      const visible = d.comments.filter((c) => c.workId === id && canSee(c.authorId)).sort(by((c) => -Date.parse(c.createdAt)));
      const view = ({ isView: _v, ...c }: (typeof visible)[number]): CommentView => ({ ...c, author: toProfile(person(c.authorId)!), replies: visible.filter((r) => r.parentId === c.id).map(view) });
      const comments = visible.filter((c) => !c.parentId && !c.isView).map(view), views = visible.filter((c) => c.isView).reverse();
      const mine = views.find((c) => c.authorId === d.me), isMaker = makes(id), ours = isMaker || w.ownerId === d.me, open = ours || answered(id); // Everyone looks with their own eyes first.
      const taps = d.likes.filter((l) => l.b === id && l.feeling && canSee(l.a)), felt = taps.map((l) => l.feeling!), feelingOf = (who: string) => (ours && taps.find((l) => l.a === who)?.feeling) || null;
      return {
        ...toWork(w), body: w.body, mediaUrl: url(w.media), comments, isMaker, askedToMake: d.makers.some((m) => m.a === d.me && m.b === id && !m.accepted),
        asked: w.ownerId === d.me ? d.makers.filter((m) => m.b === id && !m.accepted && canSee(m.a)).map((m) => toProfile(person(m.a)!)) : [],
        showcases: d.showcases.filter((s) => showVisible(s) && s.rooms.some((r) => r.workId === id)).map((s) => ({ id: s.id, title: s.title })),
        feelings: [...new Set(felt)].map((feeling) => ({ feeling, count: felt.filter((f) => f === feeling).length })).sort((a, b) => b.count - a.count || a.feeling.localeCompare(b.feeling)),
        meaning: (open && w.meaning) || null, myView: mine ? view(mine) : null, views: open ? views.filter((c) => c !== mine).map((c) => ({ ...view(c), feeling: feelingOf(c.authorId) })) : [],
        felt: ours ? taps.filter((l) => l.a !== d.me && !views.some((c) => c.authorId === l.a)).sort(by((l) => l.at)).map((l) => ({ person: toProfile(person(l.a)!), feeling: l.feeling!, at: l.at })) : [], viewCount: views.length,
        original: works().filter((x) => x.id === w.interpretsId).map((x) => toWork(x))[0] ?? null,
        interpretations: works().filter((x) => x.interpretsId === id).sort(by((x) => x.createdAt)).map((x) => toWork(x)), commentCount: comments.reduce((n, c) => n + 1 + c.replies.length, 0),
        inCollections: openCollections().filter((c) => d.items.some((i) => i.collectionId === c.id && i.workId === id)).map((c) => toCollection(c)).slice(0, 4),
        moreByOwner: works().filter((x) => x.ownerId === w.ownerId && x.id !== id).sort(by((x) => x.createdAt)).slice(0, 4).map((x) => toWork(x)),
      };
    }),
    async sendFile({ file, thumb, seconds }) {
      const kind = checkFile(file, seconds), id = (needPosting(), uid());
      ahead.set(id, { file, thumb });
      return { id, kind, mediaPath: id, thumbPath: thumb && `${id}-thumb` };
    },
    async dropFile({ id }) { ahead.delete(id); },
    createWork: write(({ width, height, seconds, sent, withIds = [], ...input }) => {
      const { file, thumb, ...fields } = { ...input, ...(sent && ahead.get(sent.id)) };
      const p = needPosting();
      limit(d.works.filter((w) => w.ownerId === p.id && age(w.createdAt) < DAY).length, LIMITS.uploadsPerDay, 'uploads today');
      const f = check(newWork, fields), mediaKind = file ? checkFile(file, seconds) : 'text';
      if (!file && !f.body) throw new KalaError('invalid', 'Write something first.');
      if (f.challengeId) {
        const c = seenChallenge(f.challengeId);
        if (c.theatreId && !c.openToAll && !roleIn(c.theatreId)) throw new KalaError('not_allowed', 'This challenge is for members of its theatre. Join first.');
        if (age(c.endsAt) >= 0) throw new KalaError('not_allowed', 'This challenge has ended.');
        if (c.disciplines.length && !c.disciplines.includes(f.discipline)) throw new KalaError('invalid', `This challenge is for ${c.disciplines.join(', ').toLowerCase()}.`);
      }
      if (!f.challengeId && f.theatreId && !roleIn(f.theatreId)) throw new KalaError('not_allowed', 'Join this theatre to share work there.');
      const theatreId = f.challengeId ? seenChallenge(f.challengeId).theatreId : f.theatreId; // An entry is shown where its challenge is.
      const membersOnly = !!theatreId && (!!f.membersOnly || d.theatres.find((t) => t.id === theatreId)?.visibility === 'members');
      checkPlace(f.placeId, theatreId ?? null);
      const original = f.interpretsId ? works().find((w) => w.id === f.interpretsId) : undefined;
      if (f.interpretsId && !original) throw new KalaError('not_available', 'The work you’re interpreting isn’t available.');
      if (original?.ownerId === p.id) throw new KalaError('not_allowed', 'Interpretations are for other people’s work.');
      const id = sent?.id ?? uid();
      ahead.delete(id);
      d.works.push({ id, ownerId: p.id, ...f, theatreId, membersOnly, body: file ? '' : f.body!, mediaKind, width, height, hidden: false, picked: false, createdAt: iso(), media: file && putFile(file), thumb: thumb && putFile(thumb) });
      if (original) notify(original.ownerId, 'interpretation', { workId: id, text: original.title });
      for (const who of withIds) try { askMaker(d.works.at(-1)!, who); } catch { /* the work is up either way */ }
      return id;
    }),
    updateWork: write((id: string, f) => {
      const { placeId, ...rest } = check(workFields, f), w = ownWork(id);
      checkPlace(placeId, w.theatreId);
      Object.assign(w, rest, placeId === undefined ? {} : { placeId });
      if (d.theatres.find((t) => t.id === w.theatreId)?.visibility === 'members') w.membersOnly = true;
    }),
    deleteWork: write((id: string) => removeWork(ownWork(id).id)),
    unlinkInterpretation: write((id: string) => {
      const w = seenWork(id);
      if (d.works.find((o) => o.id === w.interpretsId)?.ownerId !== need().id) throw new KalaError('not_allowed', 'Only the person who made the original can do that.');
      w.interpretsId = null;
    }),
    setLiked: write((id: string, on: boolean) => {
      need();
      const w = seenWork(id);
      d.likes = toggle(d.likes, id, on);
      if (on) notify(w.ownerId, 'like', { workId: id });
    }),
    askMaker: write((id: string, who: string) => askMaker(seenWork(id), who)),
    answerMaker: write((id: string, accept: boolean) => {
      const me = need().id, mine = d.makers.find((m) => m.a === me && m.b === id && !m.accepted);
      if (!mine) throw new KalaError('not_available', 'This request isn’t open any more.');
      if (!accept) { d.makers = d.makers.filter((m) => m !== mine); return; }
      mine.accepted = true;
      d.votes = d.votes.filter((v) => !(v.a === me && v.b === id)); // Nobody votes for their own work.
      notify(d.works.find((w) => w.id === id)!.ownerId, 'maker_accepted', { workId: id });
    }),
    removeMaker: write((id: string, who: string) => {
      if (who !== need().id && seenWork(id).ownerId !== d.me) throw new KalaError('not_allowed', 'Only the artist can change this work.');
      d.makers = d.makers.filter((m) => !(m.a === who && m.b === id));
    }),
    setFeeling: write((id: string, feeling: Feeling | null) => {
      const me = need().id, w = seenWork(id), had = d.likes.find((l) => l.a === me && l.b === id);
      if (!feeling) d.likes = d.likes.filter((l) => l !== had);
      else if (had) had.feeling = feeling;
      else { d.likes.push({ a: me, b: id, at: iso(), feeling }); notify(w.ownerId, 'like', { workId: id, text: feeling }); }
      if (feeling) for (const n of d.notifications) if (n.kind === 'like' && n.actorId === me && n.workId === id) n.text = feeling;
    }),
    shareView: write((workId: string, body: string) => {
      const p = need(), w = seenWork(workId), text = check(commentBody, body);
      if (w.ownerId === p.id || makes(workId)) throw new KalaError('not_allowed', 'This is your own work. Add what it means to you instead.');
      if (d.comments.some((c) => c.isView && c.workId === workId && c.authorId === p.id)) throw new KalaError('invalid', 'You’ve already said what you see in this.');
      limit(d.comments.filter((c) => c.authorId === p.id && age(c.createdAt) < HOUR).length, LIMITS.commentsPerHour, 'comments this hour');
      d.comments.push({ id: uid(), workId, authorId: p.id, parentId: null, body: text, createdAt: iso(), isView: true });
      notify(w.ownerId, 'comment', { workId, text });
    }),
    addComment: write((workId: string, body: string, parentId?: string) => {
      const p = needPosting(), w = seenWork(workId), text = check(commentBody, body);
      limit(d.comments.filter((c) => c.authorId === p.id && age(c.createdAt) < HOUR).length, LIMITS.commentsPerHour, 'comments this hour');
      const parent = parentId ? d.comments.find((c) => c.id === parentId && c.workId === workId && canSee(c.authorId)) : undefined;
      if (parentId && !parent) throw gone();
      if (parent?.parentId) throw new KalaError('invalid', 'You can only reply to a top-level comment.');
      d.comments.push({ id: uid(), workId, authorId: p.id, parentId: parentId ?? null, body: text, createdAt: iso() });
      for (const to of new Set([w.ownerId, ...(parent ? [parent.authorId] : [])])) notify(to, 'comment', { workId, text });
    }),
    deleteComment: write((id: string) => {
      const p = need(), c = d.comments.find((x) => x.id === id);
      if (!c) return;
      if (c.authorId !== p.id && d.works.find((w) => w.id === c.workId)?.ownerId !== p.id) throw new KalaError('not_allowed', 'You can only delete your own comments, or comments on your work.');
      d.comments = d.comments.filter((x) => x.id !== id && x.parentId !== id);
    }),

    challenges: read(() => {
      const all = d.challenges.filter((c) => directs(c.theatreId) || (age(c.startsAt) >= 0 && canWatch(c.theatreId))).map(toChallenge);
      const far = (c: Challenge) => Math.abs(age(c.endsAt));
      return all.sort((a, b) => Number(a.state === 'ended') - Number(b.state === 'ended') || far(a) - far(b));
    }),
    challenge: read((id: string) => { const c = seenChallenge(id); return { ...toChallenge(c), audience: audienceChoice(c), works: entriesOf(c).map((w) => toWork(w)) }; }),
    createChallenge: write((f, theatreId?: string) => { runs(theatreId ?? null); const id = uid(); d.challenges.push({ id, theatreId: theatreId ?? null, ...check(challengeFields, f) }); return id; }),
    updateChallenge: write((id: string, f) => { const c = seenChallenge(id); runs(c.theatreId); Object.assign(c, check(challengeFields, f)); }),
    deleteChallenge: write((id: string) => { runs(seenChallenge(id).theatreId); removeChallenges(new Set([id])); }),
    castVote: write((id: string, workId: string | null) => {
      const p = need(), c = seenChallenge(id);
      if (votesClose(c) <= now()) throw new KalaError('not_allowed', 'Voting has closed.');
      if (c.theatreId && !c.openToAll && !roleIn(c.theatreId)) throw new KalaError('not_allowed', 'Only members of its theatre vote here. Join first.');
      const w = workId ? entriesOf(c).find((x) => x.id === workId) : null;
      if (workId && !w) throw new KalaError('not_available', 'This work isn’t in the challenge any more.');
      if (w && (w.ownerId === p.id || makes(w.id))) throw new KalaError('not_allowed', 'You can’t vote for your own work.');
      d.votes = d.votes.filter((v) => !(v.a === p.id && v.challengeId === id));
      if (w) d.votes.push({ a: p.id, b: w.id, challengeId: id, at: iso() });
    }),
    featureChallenge: write((id: string, on: boolean) => {
      needAdmin();
      const c = seenChallenge(id), t = d.theatres.find((x) => x.id === c.theatreId);
      if (on && t && (t.visibility !== 'public' || t.hidden)) throw new KalaError('not_allowed', 'The challenge of the week has to be one that everyone can see.');
      for (const x of d.challenges) x.featured = x === c ? on : !on && x.featured;
    }),
    setExample: write((id: string, workId: string | null) => {
      const c = seenChallenge(id);
      runs(c.theatreId);
      if (workId && !entriesOf(c).some((w) => w.id === workId)) throw new KalaError('not_available', 'This work isn’t in the challenge any more.');
      c.exampleId = workId;
    }),
    winners: read(() => winsOf()),
    theatres: read(() => d.theatres.filter(findable).map(toTheatre).sort((a, b) => Number(!!b.role) - Number(!!a.role) || b.memberCount - a.memberCount || a.name.localeCompare(b.name))),
    theatre: read((id: string) => {
      const t = seenTheatre(id);
      return {
        ...toTheatre(t), star: t.star ?? null, clubs: d.theatres.filter((c) => c.partOf === id && findable(c)).map(toTheatre).sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name)),
        loved: works().filter((w) => w.theatreId === id).map((w) => ({ w, n: d.likes.filter((l) => l.b === w.id && l.a !== w.ownerId && age(l.at) < 7 * DAY).length })).filter((x) => x.n)
          .sort((a, b) => b.n - a.n || by<WorkRow>((w) => w.createdAt)(a.w, b.w)).slice(0, 3).map((x) => toWork(x.w)),
        collections: d.collections.filter((c) => c.theatreId === id && collectionVisible(c)).sort(by((c) => c.createdAt)).map((c) => toCollection(c)), showcases: d.showcases.filter((s) => s.theatreId === id && showVisible(s)).sort(by((s) => s.opensAt)).map(toShow),
        works: works().filter((w) => w.theatreId === id).sort(by((w) => w.createdAt)).map((w) => toWork(w)),
        challenges: d.challenges.filter((c) => c.theatreId === id && (directs(id) || (age(c.startsAt) >= 0 && canWatch(id)))).map(toChallenge).sort(by((c) => c.endsAt)),
        people: !d.me || !canWatch(id) ? [] : d.members.filter((m) => m.b === id && canSee(m.a)).sort((a, b) => a.role.localeCompare(b.role) || a.at.localeCompare(b.at))
          .flatMap((m) => (m.role === 'removed' ? [] : [{ person: toProfile(person(m.a)!), role: m.role }])),
      };
    }),
    createTheatre: write((f, partOf?: string) => {
      const p = needPosting(), id = uid(), t = check(theatreFields, f), home = partOf ? seenTheatre(partOf) : null;
      if (home && !roleIn(home.id)) throw new KalaError('not_allowed', 'Join this theatre to start a club in it.');
      if (home?.partOf) throw new KalaError('not_allowed', 'A club can’t have clubs of its own.');
      if (home?.visibility === 'members') t.visibility = 'members';
      sameName(t.name, partOf ?? null);
      d.theatres.push({ id, inviteCode: id.slice(0, 8), hidden: false, createdAt: iso(), partOf: partOf ?? null, ...t });
      d.members.push({ a: p.id, b: id, role: 'director', at: iso() });
      return id;
    }),
    updateTheatre: write((id: string, f) => {
      const t = seenTheatre(id), next = check(theatreFields, f);
      runs(id);
      sameName(next.name, t.partOf ?? null, id);
      if (d.theatres.find((h) => h.id === t.partOf)?.visibility === 'members') next.visibility = 'members';
      Object.assign(t, next);
      followTheatres();
      if (t.visibility !== 'members') return;
      const closed = d.theatres.filter((c) => c === t || c.partOf === id);
      for (const c of closed) c.visibility = 'members';
      for (const w of d.works) if (closed.some((c) => c.id === w.theatreId)) w.membersOnly = true;
      followTheatres();
    }),
    deleteTheatre: write((id: string) => {
      runs(seenTheatre(id).id);
      removeChallenges(new Set(d.challenges.filter((c) => c.theatreId === id).map((c) => c.id)));
      for (const w of d.works) if (w.theatreId === id) w.theatreId = null;
      for (const c of d.collections) if (c.theatreId === id) c.theatreId = null;
      d.showcases = d.showcases.filter((s) => s.theatreId !== id);
      d.places = d.places.filter((p) => p.theatreId !== id);
      d.theatres = d.theatres.filter((t) => t.id !== id);
      for (const c of d.theatres) if (c.partOf === id) release(c);
      d.members = d.members.filter((m) => m.b !== id);
      d.updates = d.updates.filter((u) => u.theatreId !== id);
      d.events = d.events.filter((e) => e.theatreId !== id);
      d.reports = d.reports.filter((r) => r.targetId !== id);
    }),
    joinTheatre: write((id: string, code?: string) => {
      const p = need(), t = seenTheatre(id), row = d.members.find((m) => m.a === p.id && m.b === id);
      if (row?.role === 'removed') throw new KalaError('not_allowed', 'A director removed you from this theatre, so you can’t join it.');
      if (t.needsInvite && code !== t.inviteCode && !p.isAdmin) throw new KalaError('not_allowed', 'You need an invite link from a member to join.');
      const home = d.theatres.find((h) => h.id === t.partOf);
      if (home && !roleIn(home.id)) {
        if (home.hidden) throw new KalaError('not_available', 'This theatre isn’t available.');
        if (d.members.some((m) => m.a === p.id && m.b === home.id)) throw new KalaError('not_allowed', `A director removed you from ${home.name}, so you can’t join its clubs.`);
        if (home.needsInvite && !p.isAdmin) throw new KalaError('not_allowed', `Join ${home.name} first. This club is part of it.`);
        d.members.push({ a: p.id, b: home.id, role: 'member', at: iso() });
      }
      if (!row) d.members.push({ a: p.id, b: id, role: 'member', at: iso() });
    }),
    leaveTheatre: write((id: string) => {
      const me = need().id, others = d.members.filter((m) => m.b === id && m.a !== me && m.role !== 'removed');
      if (roleIn(id) === 'director' && others.length && !others.some((m) => m.role === 'director')) throw new KalaError('not_allowed', 'You’re the only director. Make someone else a director first.');
      d.members = d.members.filter((m) => !(m.a === me && m.b === id && m.role !== 'removed'));
    }),
    setTheatreRole: write((id: string, who: string, role) => {
      runs(id);
      if (who === d.me) throw new KalaError('not_allowed', 'Another director has to do that for you.');
      const row = d.members.find((m) => m.a === who && m.b === id);
      if (!row) throw new KalaError('not_available', 'They aren’t a member any more.');
      row.role = role;
      if (role !== 'removed') return;
      // Someone removed from a theatre is removed from its clubs. If that leaves a club without a director, whoever removed them takes over.
      for (const c of d.theatres.filter((x) => x.partOf === id)) {
        const inClub = d.members.find((m) => m.a === who && m.b === c.id && m.role !== 'removed');
        if (!inClub) continue;
        inClub.role = 'removed';
        if (d.members.some((m) => m.b === c.id && m.role === 'director')) continue;
        d.members = [...d.members.filter((m) => !(m.a === d.me && m.b === c.id)), { a: d.me!, b: c.id, role: 'director', at: iso() }];
      }
    }),
    releaseClub: write((id: string) => { const c = seenTheatre(id); if (!c.partOf) throw new KalaError('not_allowed', 'Only a director can do that.'); runs(c.partOf); release(c); }),
    setStar: write((id: string, star) => {
      const t = seenTheatre(id);
      runs(id);
      const work = star?.kind === 'work' ? works().find((w) => w.id === star.id && w.theatreId === id) : null;
      if (star && !work && !(star.kind === 'challenge' && d.challenges.some((c) => c.id === star.id && c.theatreId === id))) throw new KalaError('not_available', 'That isn’t in this theatre any more.');
      t.star = star;
      if (work && !work.picked) { work.picked = true; notify(work.ownerId, 'picked', { system: true, workId: work.id, text: t.name }); }
    }),
    setPicked: write((id: string, on: boolean) => {
      const w = seenWork(id);
      runs(w.theatreId);
      if (!w.theatreId && !w.challengeId) throw new KalaError('not_allowed', 'Only works in a theatre or a challenge can be picked.');
      if (w.picked === on) return;
      w.picked = on;
      if (on) notify(w.ownerId, 'picked', { system: true, workId: id, text: d.theatres.find((t) => t.id === w.theatreId)?.name ?? 'KALA' });
      else d.notifications = d.notifications.filter((n) => !(n.kind === 'picked' && n.workId === id));
    }),
    launchNumbers: read(() => { needAdmin(); return countLaunch(d, now()); }),
    setFounding: write((id: string, on: boolean) => { needAdmin(); seenPerson(id).isFounding = on; }),

    places: read((theatreId: string, s?: { discipline?: string }) => (canWatch(grounds(theatreId)) ? d.places.filter((p) => p.theatreId === grounds(theatreId)).sort((a, b) => a.name.localeCompare(b.name)).map((p) => toPlace(p, s?.discipline)) : [])),
    place: read((id: string) => { const p = seenPlace(id); return { ...toPlace(p), theatre: theatreRef(p.theatreId), works: placedAt(id).slice(0, 60).map((w) => toWork(w)) }; }),
    savePlace: write((theatreId: string, input, id?: string) => {
      need();
      const f = check(placeFields, input), home = grounds(theatreId), same = d.places.find((p) => p.theatreId === home && p.name.toLocaleLowerCase() === f.name.toLocaleLowerCase());
      if (!home || !(roleIn(home) || roleIn(theatreId) || directs(home))) throw new KalaError('not_allowed', 'Join this theatre to add a place.');
      if (id) {
        if (!directs(home)) throw new KalaError('not_allowed', 'Only a director can change a place.');
        if (same && same.id !== id) throw new KalaError('invalid', 'There’s already a place with that name.');
        Object.assign(seenPlace(id), f);
        return id;
      }
      if (same) return same.id;
      if (d.places.filter((p) => p.theatreId === home).length >= 30) throw new KalaError('not_allowed', 'A theatre can have 30 places at most. Choose one that’s there.');
      const p = { id: uid(), theatreId: home, ...f };
      d.places.push(p);
      return p.id;
    }),
    deletePlace: write((id: string) => {
      if (!directs(seenPlace(id).theatreId)) throw new KalaError('not_allowed', 'Only a director can remove a place.');
      d.places = d.places.filter((p) => p.id !== id);
      for (const w of d.works) if (w.placeId === id) w.placeId = null;
    }),
    showcases: read(() => d.showcases.map((s) => ({ s, card: toShow(s) })).filter((x) => showVisible(x.s) && x.card.state === 'open' && x.card.count).sort(by((x) => x.card.opensAt)).map((x) => x.card).slice(0, 12)),
    showcase: read((id: string) => { const s = seenShow(id); return { ...toShow(s), rooms: roomsIn(s).map(({ w, label }) => ({ work: { ...toWork(w), body: w.body }, mediaUrl: url(w.media), label })) }; }),
    saveShowcase: write((theatreId: string, input, id?: string) => {
      runs(theatreId);
      const f = check(showcaseFields, input), old = id ? seenShow(id) : undefined;
      if (f.rooms.some((r) => { const w = works().find((x) => x.id === r.workId); return !w || (w.membersOnly && w.theatreId !== theatreId); })) throw new KalaError('not_available', 'One of these works can’t be shown here any more.');
      const before = new Set(old?.rooms.map((r) => r.workId)), s: Show = Object.assign(old ?? { id: uid(), theatreId }, f);
      if (!old) d.showcases.push(s);
      for (const { workId } of f.rooms) if (!before.has(workId)) for (const to of [d.works.find((w) => w.id === workId)!.ownerId, ...d.makers.filter((m) => m.b === workId && m.accepted).map((m) => m.a)]) notify(to, 'showcase', { workId, text: f.title });
      return s.id;
    }),
    deleteShowcase: write((id: string) => { runs(seenShow(id).theatreId); d.showcases = d.showcases.filter((s) => s.id !== id); }),
    leaveShowcase: write((id: string, workId: string) => { const s = seenShow(id); ownWork(workId); s.rooms = s.rooms.filter((r) => r.workId !== workId); }),
    myCollections: read((workId?: string) => d.collections.filter((c) => (c.theatreId ? !!roleIn(c.theatreId) : c.ownerId === need().id)).sort(by((c) => c.createdAt))
      .map((c) => toCollection(c, workId ? { containsWork: d.items.some((i) => i.collectionId === c.id && i.workId === workId) } : {}))),
    collection: read((id: string) => { const c = seenCollection(id); return { ...toCollection(c), works: worksIn(id).map((w) => toWork(w)), addedBy: !c.theatreId ? {} : Object.fromEntries(itemsOf(id).flatMap((i) => (i.by ? [[i.workId, { id: i.by, name: person(i.by)!.displayName }]] : []))) }; }),
    createCollection: write((f, firstWorkId?: string) => {
      const p = needPosting(), fields = check(collectionFields, f);
      if (firstWorkId) seenWork(firstWorkId);
      if (fields.theatreId && !roleIn(fields.theatreId)) throw new KalaError('not_allowed', 'Join this theatre to curate with it.');
      const id = uid();
      d.collections.push({ id, ownerId: p.id, ...fields, featured: false, createdAt: iso() });
      followTheatres();
      if (firstWorkId) addItem(id, firstWorkId);
      return id;
    }),
    updateCollection: write((id: string, f) => { const c = ownCollection(id); Object.assign(c, check(collectionFields, f), { theatreId: c.theatreId }); followTheatres(); if (!c.isPublic) c.featured = false; }),
    deleteCollection: write((id: string) => { ownCollection(id); d.collections = d.collections.filter((c) => c.id !== id); d.items = d.items.filter((i) => i.collectionId !== id); }),
    setInCollection: write((id: string, workId: string, on: boolean) => {
      const c = seenCollection(id), me = need().id;
      if (!edits(c) && !(adds(c) && (on || d.items.some((i) => i.collectionId === id && i.workId === workId && i.by === me)))) throw new KalaError('not_allowed', c.theatreId ? 'Members can take out only what they added.' : 'Only the person who made this collection can change it.');
      if (on) addItem(id, workId); else d.items = d.items.filter((i) => !(i.collectionId === id && i.workId === workId));
    }),
    reorderCollection: write((id: string, ids: string[]) => {
      ownCollection(id);
      const items = itemsOf(id);
      const visible = new Set(worksIn(id).map((w) => w.id));
      if (ids.length !== visible.size || new Set(ids).size !== ids.length || ids.some((x) => !visible.has(x))) throw new KalaError('invalid', 'This collection changed. Reload it and try again.');
      // Works the owner can't currently see keep their place at the end.
      [...ids, ...items.map((i) => i.workId).filter((x) => !visible.has(x))].forEach((w, n) => { items.find((i) => i.workId === w)!.position = n; });
    }),

    profile: read((name: string) => {
      const row = d.profiles.find((p) => p.username === name && p.onboarded);
      if (!row) throw gone();
      const p = seenPerson(row.id), isMe = p.id === d.me, theirs = connectedTo(p.id), mine = new Set(d.me ? connectedTo(d.me) : []);
      return {
        ...toArtist(p, myTaste()), isMe,
        followingCount: d.follows.filter((f) => f.a === p.id && canSee(f.b)).length, connectionCount: theirs.length,
        mutuals: isMe ? [] : theirs.filter((id) => mine.has(id)).map((id) => toProfile(person(id)!)),
        theatres: !isMe && !p.showTheatres ? [] : d.theatres.filter((t) => roleIn(t.id, p.id) && !t.hidden && canWatch(t.id)).sort((a, b) => Number(!!a.partOf) - Number(!!b.partOf) || a.name.localeCompare(b.name)).map((t) => ({ id: t.id, name: t.name, role: roleIn(t.id, p.id)! })),
        spotlight: d.spotlight.filter((s) => s.a === p.id).flatMap((s) => works().filter((w) => w.id === s.b)).slice(0, 3).map((w) => toWork(w)), badges: badgesOf(p), wins: winsOf(p.id),
        works: d.works.filter((w) => (w.ownerId === p.id || makes(w.id, p.id)) && workVisible(w)).sort(by((w) => w.createdAt)).map((w) => toWork(w)),
        collections: d.collections.filter((c) => c.ownerId === p.id && !c.theatreId && (isMe || c.isPublic)).map((c) => toCollection(c)),
      };
    }),
    setFollowing: write((id: string, on: boolean) => { notSelf(id); d.follows = toggle(d.follows, id, on); if (on) notify(id, 'follow'); }),
    requestConnection: write((to: string, r) => {
      notSelf(to);
      const me = needPosting().id, f = check(connectionRequest, r), existing = link(me, to);
      if (existing?.status === 'accepted') return;
      if (existing?.from === me || (!existing && stateWith(to) === 'outgoing')) throw new KalaError('already_requested', 'You’ve already sent a request. It’s waiting for an answer.');
      if (existing) { // Both people asked, so they're connected.
        Object.assign(existing, { status: 'accepted', respondedAt: iso() });
        return notify(to, 'connection_accepted');
      }
      const mine = d.connections.filter((c) => c.from === me);
      // The message doesn't reveal that the earlier request was declined.
      if (mine.some((c) => c.to === to && c.status === 'declined' && age(c.respondedAt!) < LIMITS.retryAfterDeclineDays * DAY))
        throw new KalaError('too_soon', 'You asked recently. You can send this person another request later.');
      limit(mine.filter((c) => age(c.createdAt) < DAY).length, LIMITS.connectionRequestsPerDay, 'connection requests today');
      d.connections.push({ id: uid(), from: me, to, ...f, status: 'pending', createdAt: iso(), respondedAt: null });
      notify(to, 'connection_request', { text: f.note || f.reason });
    }),
    respondConnection: write((id: string, accept: boolean) => {
      const me = need().id, c = d.connections.find((x) => x.id === id && x.to === me && x.status === 'pending');
      if (!c || expired(c)) throw new KalaError('not_available', 'This request has expired or was withdrawn.');
      c.status = accept ? 'accepted' : 'declined';
      c.respondedAt = iso();
      if (accept) notify(c.from, 'connection_accepted');
    }),
    removeConnection: write((id: string) => {
      const me = need().id;
      for (const c of d.connections) if (c.id === id && c.from === me && c.status === 'declined') c.withdrawn = true;
      d.connections = d.connections.filter((c) => !(c.id === id && c.status !== 'declined' && (c.from === me || (c.to === me && c.status === 'accepted'))));
    }),
    connections: read(() => {
      const me = need().id;
      const rows = d.connections.filter((c) => (c.from === me || c.to === me) && !expired(c)).sort(by((c) => c.createdAt));
      const view = (c: ConnectionRow) => ({ id: c.id, person: toProfile(person(c.from === me ? c.to : c.from)!), reason: c.reason, note: c.note, createdAt: c.createdAt });
      return {
        incoming: rows.filter((c) => c.status === 'pending' && c.to === me).map(view),
        outgoing: rows.filter((c) => c.from === me && looksPending(c)).map(view),
        connected: rows.filter((c) => c.status === 'accepted').map(view),
      };
    }),
    setBlocked: write((id: string, on: boolean) => {
      const me = need().id;
      if (id === me) throw new KalaError('not_allowed', 'You can’t block yourself.');
      if (person(id)?.isAdmin) throw new KalaError('not_allowed', 'KALA team accounts can’t be blocked.');
      d.blocks = toggle(d.blocks, id, on);
      if (!on) return;
      const pair = (x: string, y: string) => (x === me && y === id) || (x === id && y === me);
      d.follows = d.follows.filter((f) => !pair(f.a, f.b));
      d.connections = d.connections.filter((c) => !pair(c.from, c.to));
      d.notifications = d.notifications.filter((n) => !(n.actorId && pair(n.userId, n.actorId)));
    }),
    blocked: read(() => d.blocks.filter((b) => b.a === need().id).map((b) => toProfile(person(b.b)!))),

    conversations: read(() => {
      const me = need().id, connected = connectedTo(me);
      const people = new Set([...connected, ...d.messages.flatMap((m) => (m.from === me ? [m.to] : m.to === me ? [m.from] : []))]);
      return [...people].filter(canSee).map((id) => {
        const all = between(me, id), last = all.at(-1);
        return { person: toProfile(person(id)!), last: last ? toMessage(last) : null, unread: all.filter((m) => m.to === me && !m.read).length, canSend: connected.includes(id) };
      }).sort((a, b) => (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? '') || a.person.displayName.localeCompare(b.person.displayName));
    }),
    conversation: read((name: string, most: number) => {
      const me = need().id, them = d.profiles.find((p) => p.username === name && p.onboarded && p.id !== me && canSee(p.id));
      if (!them) throw new KalaError('not_available', 'This conversation isn’t available.');
      const all = between(me, them.id);
      return { person: toProfile(them), canSend: connectedTo(me).includes(them.id), messages: all.slice(-most).map(toMessage), hasMore: all.length > most };
    }),
    sendMessage: write((to: string, body: string) => {
      const me = needPosting().id, text = check(messageBody, body);
      if (!connectedTo(me).includes(to)) throw new KalaError('not_allowed', 'You can only message people you’re connected with.');
      limit(d.messages.filter((m) => m.from === me && age(m.createdAt) < HOUR).length, LIMITS.messagesPerHour, 'messages this hour');
      d.messages.push({ id: uid(), from: me, to, body: text, createdAt: iso(), read: false });
    }),
    markConversationRead: write((id: string) => { const me = need().id; for (const m of d.messages) if (m.to === me && m.from === id) m.read = true; }),

    guide: read(() => {
      const me = need().id, newest = works().sort(by((w) => w.createdAt)), others = newest.filter((w) => w.ownerId !== me), theirs = new Set(others.map((w) => w.id));
      const mine = newest.filter((w) => w.ownerId === me), heard = d.comments.filter((c) => c.isView && c.authorId !== me && canSee(c.authorId) && mine.some((w) => w.id === c.workId)).sort(by((c) => c.createdAt));
      const answered = (id: string) => d.comments.some((c) => c.parentId === id && c.authorId === me);
      return guideProgress({
        mine: mine.map((w) => ({ id: w.id, hasMeaning: !!w.meaning })), others: others.map((w) => ({ id: w.id, by: person(w.ownerId)!.username })),
        felt: d.likes.filter((l) => l.a === me && theirs.has(l.b)).sort(by((l) => l.at)).map((l) => l.b), said: d.comments.filter((c) => c.isView && c.authorId === me && theirs.has(c.workId)).map((c) => c.workId),
        waiting: heard.filter((c) => !answered(c.id)).map((c) => c.workId), replied: heard.some((c) => answered(c.id)),
        inTheatre: d.members.some((m) => m.a === me && m.role !== 'removed'), metSomeone: d.follows.some((f) => f.a === me) || d.connections.some((c) => c.from === me || (c.to === me && c.status === 'accepted')),
      });
    }),
    badges: read(() => {
      const p = meRow();
      if (!p) return { messages: 0, notifications: 0, requests: 0, reports: 0 };
      return {
        messages: new Set(d.messages.filter((m) => m.to === p.id && !m.read && canSee(m.from)).map((m) => m.from)).size,
        notifications: groupNotifications(d.notifications.filter((n) => n.userId === p.id && !n.read)).length,
        requests: d.connections.filter((c) => c.to === p.id && c.status === 'pending' && !expired(c)).length,
        reports: p.isAdmin ? d.reports.filter((r) => r.status === 'open').length + d.appeals.filter((a) => !a.decidedAt).length + d.complaints.filter((c) => !c.answeredAt).length + waiting().filter((s) => s.decidedBy !== p.id).length : 0,
      };
    }),
    notifications: read(() => {
      const me = need().id;
      return groupNotifications(d.notifications.filter((n) => n.userId === me)).map((g) => {
        const n = g[0]!, w = d.works.find((x) => x.id === n.workId);
        return { id: n.id, kind: n.kind, createdAt: n.createdAt, read: n.read, text: n.text ?? undefined, work: w && toWork(w), actors: g.flatMap((x) => { const p = x.actorId && person(x.actorId); return p ? [toProfile(p)] : []; }) };
      });
    }),
    markNotificationsRead: write(() => { const me = needAnyone().id; for (const n of d.notifications) if (n.userId === me) n.read = true; }),

    report: write((targetType, targetId: string, input) => {
      const p = need(), f = check(reportFields, input);
      limit(d.reports.filter((r) => r.reporterId === p.id && age(r.createdAt) < DAY).length, LIMITS.reportsPerDay, 'reports today');
      const ownerId = targetType === 'work' ? seenWork(targetId).ownerId : targetType === 'profile' ? seenPerson(targetId).id : targetType === 'theatre' ? d.members.find((m) => m.b === seenTheatre(targetId).id && m.role === 'director')?.a : targetType === 'message' ? d.messages.find((m) => m.id === targetId && m.to === p.id)?.from : d.comments.find((c) => c.id === targetId)?.authorId;
      if (targetType === 'message' && ownerId) seenPerson(ownerId);
      if (!ownerId) throw gone();
      if (ownerId === p.id) throw new KalaError('not_allowed', 'You can’t report yourself.');
      const urgent = f.reason === 'child_safety' || f.reason === 'sexual', w = d.works.find((x) => x.id === targetId);
      // Hidden at once, until a moderator looks. One person can do that three times a day, and not to work that was already checked.
      const held = d.hideAtOnce && urgent && !!w && d.reports.filter((r) => r.reporterId === p.id && r.held && age(r.createdAt) < DAY).length < 3 && !d.actions.some((a) => a.targetId === targetId && ['dismiss', 'restore'].includes(a.action) && ['child_safety', 'sexual'].includes(a.reason));
      d.reports.push({ id: uid(), reporterId: p.id, targetType, targetId, ownerId, ...f, createdAt: iso(), status: 'open', resolvedBy: null, resolvedAt: null, held });
      if (held) {
        w.hidden = true;
        logged(null, 'hold', 'work', targetId, ownerId, w.title, f.reason);
        notify(ownerId, 'content_hidden', { system: true, workId: w.id, text: `“${w.title}” is hidden while KALA checks a report about it. You’ll hear the outcome here.` });
      }
      if (urgent) tellModerators(`Urgent: something was reported for ${f.reason === 'sexual' ? 'nudity. Decide within 2 hours.' : 'child safety. Decide within 1 hour.'}`);
    }),
    reports: read(() => {
      needAdmin();
      return d.reports.filter((r) => r.status === 'open').map((r) => {
        const rule = REPORT_RULES[r.reason], w = d.works.find((x) => x.id === r.targetId), owner = person(r.ownerId)!;
        return {
          id: r.id, targetType: r.targetType, targetId: r.targetId, reason: r.reason, note: r.note, createdAt: r.createdAt, severity: rule.severity,
          overdue: age(r.createdAt) > rule.targetHours * HOUR, held: !!r.held, takenBy: person(r.takenBy ?? '')?.displayName ?? null, mine: r.takenBy === d.me, strikes: strikes(r.ownerId), wrongReports: wrongReports(r.reporterId), copyrightStrikes: strikes(r.ownerId, 'stolen'), ownerSuspended: !!suspension(r.ownerId), reporter: toProfile(person(r.reporterId)!), owner: toProfile(owner), work: w && toWork(w),
          excerpt: w?.title ?? d.theatres.find((t) => t.id === r.targetId)?.name ?? d.comments.find((c) => c.id === r.targetId)?.body ?? d.messages.find((m) => m.id === r.targetId)?.body ?? owner.bio,
        };
      }).sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.createdAt.localeCompare(b.createdAt));
    }),
    resolveReport: write((id: string, action: 'dismiss' | 'hide') => {
      const admin = needAdmin(), r = d.reports.find((x) => x.id === id && x.status === 'open');
      if (!r) return;
      if (action === 'hide' && r.targetType === 'profile') throw new KalaError('not_allowed', 'To act on a profile, suspend the person.');
      const comment = d.comments.find((c) => c.id === r.targetId), w = d.works.find((x) => x.id === r.targetId), theatre = d.theatres.find((t) => t.id === r.targetId), message = d.messages.find((m) => m.id === r.targetId);
      const subject = (w?.title ?? theatre?.name ?? comment?.body ?? message?.body ?? person(r.ownerId)?.displayName ?? '').slice(0, 200);
      if (action === 'hide') {
        if (w) w.hidden = true;
        if (theatre) theatre.hidden = true;
        const what = w ? `“${w.title}” was hidden after a report.` : theatre ? `Your theatre “${theatre.name}” was hidden after a report.` : message ? 'A message you sent was removed after a report.' : 'Your comment was removed after a report.';
        notify(r.ownerId, 'content_hidden', { system: true, workId: w?.id ?? comment?.workId, text: `${what} To ask for another look, open Settings on KALA’s website and choose Decisions.` });
      } else if (w && d.reports.some((x) => x.targetId === w.id && x.held && x.status === 'open')) {
        w.hidden = false;
        notify(r.ownerId, 'content_hidden', { system: true, workId: w.id, text: `“${w.title}” is back. KALA checked the report, and it stays up.` });
      }
      logged(admin.id, action, r.targetType, r.targetId, r.ownerId, subject, r.reason);
      settle(r.targetId, action === 'hide', action === 'hide' ? 'We reviewed your report and removed the content. Thank you.' : 'We reviewed your report and the content stays up. It doesn’t break the Community Guidelines.');
      if (action === 'hide' && (comment || message)) {
        const gone = (c: Data['comments'][number]) => c.id === r.targetId || c.parentId === r.targetId;
        d.removed.push({ id: r.targetId, comments: d.comments.filter(gone), messages: message ? [message] : [] });
        d.comments = d.comments.filter((c) => !gone(c));
        d.messages = d.messages.filter((m) => m.id !== r.targetId);
      }
    }),
    standing: read(() => standingOf(needAnyone().id)),
    appeal: write((decisionId: string, words: string) => {
      const p = needAnyone(), m = d.actions.find((a) => a.id === decisionId && a.ownerId === p.id && answerable(a)), statement = check(appealWords, words);
      if (!m) throw new KalaError('not_available', 'This decision can’t be appealed any more.');
      if (d.appeals.some((a) => a.actionId === m.id)) throw new KalaError('not_allowed', 'You’ve already replied to this decision.');
      d.appeals.push({ id: uid(), actionId: m.id, personId: p.id, statement, createdAt: iso(), decidedAt: null, restored: null, answer: '' });
      tellModerators('Someone asked for another look at a decision.');
    }),
    fileComplaint: write((input) => {
      const f = check(complaintFields, input), number = Math.max(1000, ...d.complaints.map((c) => c.number)) + 1;
      limit(d.complaints.filter((c) => c.email.toLowerCase() === f.email.toLowerCase() && age(c.createdAt) < DAY).length, 5, 'complaints today');
      d.complaints.push({ id: uid(), number, ...f, createdAt: iso(), answeredAt: null, answer: '' });
      tellModerators(f.kind === 'intimate' ? `Urgent: complaint ${number} is about an intimate image. Decide within 2 hours.` : f.kind === 'order' ? `Urgent: complaint ${number} is a court or government order. Act within 3 hours.` : `Complaint ${number} has arrived. Settle it within 7 days.`);
      return number;
    }),
    complaintStatus: read((number: number, email: string) => {
      const c = d.complaints.find((x) => x.number === number && x.email.toLowerCase() === email.trim().toLowerCase());
      if (!c) throw new KalaError('not_available', 'No complaint has that number and email address. Check both.');
      return { number: c.number, kind: c.kind, createdAt: c.createdAt, answeredAt: c.answeredAt, answer: c.answer };
    }),
    desk: read(() => {
      const admin = needAdmin();
      return {
        hideAtOnce: d.hideAtOnce,
        appeals: d.appeals.filter((a) => !a.decidedAt).map((a) => {
          const m = d.actions.find((x) => x.id === a.actionId)!;
          return {
            id: a.id, person: toProfile(person(a.personId)!), action: m.action as Decision['action'], targetType: m.targetType as ReportTarget, targetId: m.targetId, subject: m.subject, reason: m.reason as ReportReason, note: m.note,
            decidedAt: m.createdAt, decidedBy: person(m.moderatorId ?? '')?.displayName ?? null, statement: a.statement, createdAt: a.createdAt, mayDecide: mayReview(m),
          };
        }),
        toApprove: waiting().map((s) => ({ id: s.id, person: toProfile(person(s.personId)!), reason: s.reason, note: s.note, until: s.until!, mine: s.decidedBy === admin.id })),
        complaints: d.complaints.filter((c) => !c.answeredAt).map(({ answeredAt: _w, answer: _a, ...c }) => c),
      };
    }),
    decideAppeal: write((id: string, restore: boolean, words: string) => {
      const admin = needAdmin(), a = d.appeals.find((x) => x.id === id && !x.decidedAt), answer = check(decisionWords, words);
      if (!a) return;
      const m = d.actions.find((x) => x.id === a.actionId)!;
      if (!mayReview(m)) throw new KalaError('not_allowed', 'You took this decision, so a different moderator has to look again.');
      if (restore) {
        const w = d.works.find((x) => x.id === m.targetId), t = d.theatres.find((x) => x.id === m.targetId), s = limited(m.targetId), kept = d.removed.find((x) => x.id === m.targetId);
        if (w) w.hidden = false;
        if (t) t.hidden = false;
        if (s) s.liftedAt = iso();
        if (kept) { d.comments.push(...kept.comments.filter((c) => d.works.some((x) => x.id === c.workId) && person(c.authorId))); d.messages.push(...kept.messages.filter((x) => person(x.from) && person(x.to))); d.removed = d.removed.filter((x) => x !== kept); }
      }
      Object.assign(a, { decidedAt: iso(), restored: restore, answer });
      logged(admin.id, restore ? 'restore' : 'uphold', m.targetType, m.targetId, m.ownerId, m.subject, m.reason, answer);
      notify(a.personId, 'report_outcome', { system: true, text: `We looked again and ${restore ? 'changed' : 'kept'} our decision about ${m.targetType === 'profile' ? 'your account' : `“${m.subject.slice(0, 60)}”`}: ${answer}` });
    }),
    answerComplaint: write((id: string, words: string) => {
      const admin = needAdmin(), c = d.complaints.find((x) => x.id === id && !x.answeredAt), answer = check(decisionWords, words);
      if (!c) return;
      Object.assign(c, { answeredAt: iso(), answer });
      logged(admin.id, 'answer_complaint', 'complaint', c.id, null, `Complaint ${c.number}`, c.kind, answer);
    }),
    findMembers: read((q: string) => {
      needAdmin();
      const term = q.trim().toLowerCase();
      if (term.length < 2) return [];
      return d.profiles.filter((p) => p.onboarded && (p.username.startsWith(term.replace(/^@/, '')) || p.displayName.toLowerCase().includes(term) || p.email === term)).slice(0, 20).map((p) => {
        const s = limited(p.id), days = d.visits[p.id];
        return { person: toProfile(p), joinedAt: p.termsAcceptedAt!, lastSignIn: days?.length ? `${days.at(-1)}T06:00:00Z` : null, emailConfirmed: true, strikes: strikes(p.id), wrongReports: wrongReports(p.id), suspension: s && { scope: s.scope, reason: s.reason, note: s.note, since: s.since, until: s.until } };
      });
    }),
    suspend: write((id: string, input) => {
      const admin = needAdmin(), f = check(suspensionFields, input), p = person(id);
      if (!p?.onboarded) throw new KalaError('not_available', 'This person isn’t on KALA.');
      if (p.isAdmin) throw new KalaError('not_allowed', 'KALA team accounts can’t be suspended.');
      if (limited(id)) throw new KalaError('not_allowed', 'This person is already suspended or stopped from posting. End that first to change it.');
      d.suspensions.push({ id: uid(), personId: id, scope: f.scope, reason: f.reason, note: f.note, since: iso(), until: new Date(now() + (f.days ?? 30) * DAY).toISOString(), forGood: f.days === null, decidedBy: admin.id, approvedBy: null, liftedAt: null });
      if (f.scope === 'posting') notify(id, 'report_outcome', { system: true, text: `You can’t post for ${f.days === 1 ? '1 day' : `${f.days} days`}, but you can still look around. To read why and reply, open Settings on KALA’s website and choose Decisions.` });
      logged(admin.id, f.scope === 'posting' ? 'restrict' : 'suspend', 'profile', id, id, p.displayName, f.reason, `${f.days === null ? 'For good, if a second moderator agrees.' : f.days === 1 ? '1 day.' : `${f.days} days.`} ${f.note}`);
      settle(id, true, 'We reviewed your report and acted on the account. Thank you.');
    }),
    takeReport: write((id: string) => {
      const admin = needAdmin(), r = d.reports.find((x) => x.id === id && x.status === 'open' && !x.takenBy);
      if (!r) throw new KalaError('not_available', 'Someone has already taken this report.');
      r.takenBy = admin.id;
      logged(admin.id, 'take', r.targetType, r.targetId, r.ownerId, 'Report', r.reason);
    }),
    setHideAtOnce: write((on: boolean) => {
      const admin = needAdmin();
      if (d.hideAtOnce === on) return;
      d.hideAtOnce = on;
      logged(admin.id, 'setting', 'profile', admin.id, null, `Hiding at once turned ${on ? 'on' : 'off'}`, 'other');
    }),
    approveSuspension: write((id: string) => {
      const admin = needAdmin(), s = waiting().find((x) => x.id === id);
      if (!s) throw new KalaError('not_available', 'This isn’t waiting for an answer any more.');
      if (s.decidedBy === admin.id) throw new KalaError('not_allowed', 'A different moderator has to agree to this.');
      Object.assign(s, { approvedBy: admin.id, until: null });
      logged(admin.id, 'suspend_for_good', 'profile', s.personId, s.personId, person(s.personId)!.displayName, s.reason, s.note);
    }),
    liftSuspension: write((id: string, words: string) => {
      const admin = needAdmin(), s = limited(id), note = check(decisionWords, words);
      if (!s) return;
      s.liftedAt = iso();
      logged(admin.id, 'lift', 'profile', id, id, person(id)!.displayName, s.reason, note);
      notify(id, 'report_outcome', { system: true, text: 'You can use all of KALA again. Welcome back.' });
    }),
    decisionLog: read(() => { needAdmin(); return [...d.actions].reverse().slice(0, 100).map((a) => ({ id: a.id, action: a.action, targetType: a.targetType, subject: a.subject, reason: a.reason, note: a.note, rules: TERMS_VERSION, createdAt: a.createdAt, moderator: a.moderatorId ? person(a.moderatorId)?.displayName ?? 'Someone who has left' : null, owner: person(a.ownerId ?? '')?.displayName ?? null })); }),
    useNumbers: read(() => { needAdmin(); return { events: Object.entries(d.use).map(([event, week]) => ({ event, week, before: 0 })).sort(by((e) => e.week)), errors: [] }; }),
    setFeatured: write((id: string, on: boolean) => { needAdmin(); const c = seenCollection(id); if (!c.isPublic) throw new KalaError('not_allowed', 'Only public collections can be featured.'); c.featured = on; }),

    people: read(() => d.profiles.filter((p) => p.onboarded).map(toProfile)),
    actAs: write((id: string) => { if (person(id)) d.me = id; }),
    reset: write(() => { d = seed(now()); }),
  };
}
