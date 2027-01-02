import { beforeEach, expect, it } from 'vitest';
import { DAY, starOf } from '@kala/business-logic';
import type { KalaError } from '@kala/types';
import { createDemoApi, type DemoApi } from './api';
import { memoryStore } from './store';

let now: number, api: DemoApi;
const as = (id: string) => api.actAs(id);
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: KalaError) => e.code);
const ask = { reason: 'I like your work' as const, note: '' };
beforeEach(() => { now = Date.parse('2026-12-23T10:00:00Z'); api = createDemoApi(memoryStore(), () => now); });

it('asks signed-out visitors to sign in, but lets them view public pages', async () => {
  expect(await code(api.setLiked('dusk', true))).toBe('signed_out');
  expect((await api.collection('c-oldcity')).works).toHaveLength(5);
  expect((await api.work('dusk')).title).toBeTruthy();
});

it('keeps private collections private, even by direct link', async () => {
  await as('imran');
  expect(await code(api.collection('c-private'))).toBe('not_available');
  expect((await api.profile('ananya')).collections.map((c) => c.id)).toEqual(['c-ananya']);
  await as('ananya');
  expect((await api.collection('c-private')).count).toBe(2);
});

it('recommends people with a reason, and never me or people I follow', async () => {
  await as('ananya');
  const people = await api.discoverArtists({});
  expect(people.length).toBeGreaterThan(0);
  expect(people.every((p) => p.reasons.length > 0)).toBe(true);
  expect(people.map((p) => p.id)).not.toContain('ananya');
  expect(people.some((p) => p.following)).toBe(false);
});

it('blocks both ways and removes the connection', async () => {
  await as('ananya');
  await api.setBlocked('arjun', true);
  expect(await code(api.profile('arjun'))).toBe('not_available');
  expect((await api.connections()).connected.map((c) => c.person.id)).not.toContain('arjun');
  await as('arjun');
  expect(await code(api.work('monsoon'))).toBe('not_available');
  expect(await api.discoverWorks({ q: 'ananya' })).toHaveLength(0);
  expect((await api.collection('c-mono')).works.map((w) => w.id)).toEqual(['banyan']);
});

it('connects two people who ask each other', async () => {
  await as('ananya');
  await api.requestConnection('imran', ask);
  expect((await api.connections()).connected.map((c) => c.person.id)).toContain('imran');
});

it('keeps a decline private, and allows asking again only after 90 days', async () => {
  await as('ananya');
  const sara = (await api.connections()).incoming.find((c) => c.person.id === 'sara')!;
  await api.respondConnection(sara.id, false);
  await as('sara');
  expect(await api.notifications()).toHaveLength(0);
  expect((await api.profile('ananya')).connection).toBe('outgoing');
  expect(await code(api.requestConnection('ananya', ask))).toBe('already_requested');
  await api.removeConnection(sara.id);
  expect((await api.connections()).outgoing).toHaveLength(0);
  expect(await code(api.requestConnection('ananya', ask))).toBe('too_soon');
  now += 91 * DAY;
  expect(await code(api.requestConnection('ananya', ask))).toBe('ok');
});

it('limits connection requests to 20 a day', async () => {
  const ids: string[] = [];
  for (let i = 0; i < 21; i++) {
    await api.signIn(`p${i}@example.com`, '/');
    ids.push((await api.session())!.id);
    await api.completeOnboarding({ role: 'artist', displayName: `P${i}`, username: `person_${i}`, bio: '', city: '', showCity: false, disciplines: ['Music'], interests: ['a', 'b', 'c', 'd', 'e'], adult: true, terms: true });
  }
  await as('meher');
  for (const id of ids.slice(0, 20)) await api.requestConnection(id, ask);
  expect(await code(api.requestConnection(ids[20]!, ask))).toBe('rate_limited');
});

it('saves collection order and closes the gap when a work is deleted', async () => {
  await as('arjun');
  await api.reorderCollection('c-mono', ['banyan', 'arches', 'wires']);
  expect((await api.collection('c-mono')).works.map((w) => w.id)).toEqual(['banyan', 'arches', 'wires']);
  expect(await code(api.reorderCollection('c-mono', ['banyan']))).toBe('invalid');
  await as('ananya');
  await api.deleteWork('arches');
  await as('arjun');
  expect((await api.collection('c-mono')).works.map((w) => w.id)).toEqual(['banyan', 'wires']);
});

it('hides reported work from everyone but its artist, and tells both people', async () => {
  await as('arjun');
  expect(await code(api.reports())).toBe('not_allowed');
  await as('kala_team');
  const [first, second] = await api.reports();
  expect([first!.severity, second!.overdue]).toEqual(['high', true]);
  await api.resolveReport(first!.id, 'hide');
  await as('arjun');
  expect(await code(api.work('auto'))).toBe('not_available');
  expect((await api.notifications())[0]!.kind).toBe('report_outcome');
  await as('sara');
  expect((await api.work('auto')).hidden).toBe(true);
  expect((await api.notifications())[0]!.kind).toBe('content_hidden');
});

it('removes everything when an account is deleted', async () => {
  await as('ananya');
  await api.deleteAccount();
  expect(await api.session()).toBeNull();
  expect(await code(api.profile('ananya'))).toBe('not_available');
  await as('arjun');
  expect((await api.collection('c-oldcity')).works.map((w) => w.id)).toEqual(['dusk', 'windows', 'auto']);
  expect(await code(api.notifications())).toBe('ok');
});

it('hides a city that someone chose not to show', async () => {
  await as('kavya');
  await api.updateProfile({ showCity: false });
  await as('arjun');
  expect((await api.profile('kavya')).city).toBe('');
  expect(await api.discoverArtists({ q: 'kavya', city: 'Hyderabad' })).toHaveLength(0);
});

it('keeps messages between the two people, who must be connected', async () => {
  await as('ananya');
  expect((await api.badges()).messages).toBe(2);
  expect((await api.conversations()).map((c) => [c.person.id, c.unread])).toEqual([['ravi', 1], ['arjun', 1], ['kavya', 0]]);
  await api.markConversationRead('ravi');
  await api.sendMessage('ravi', ' Yes. I’ll bring biscuits. ');
  expect((await api.conversation('ravi', 2)).messages.map((m) => [m.mine, m.body.slice(0, 8)])).toEqual([[false, 'Saturday'], [true, 'Yes. I’l']]);
  expect(await code(api.sendMessage('imran', 'Hello'))).toBe('not_allowed');
  await as('imran');
  expect((await api.conversation('ravi', 60)).messages).toEqual([]);
  await as('ravi');
  expect((await api.badges()).messages).toBe(1);
  await api.setBlocked('ananya', true);
  expect(await code(api.conversation('ananya', 60))).toBe('not_available');
  expect((await api.conversations()).map((c) => c.person.id)).not.toContain('ananya');
});

it('shows members-only videos to members alone', async () => {
  expect((await api.videos()).map((v) => v.id)).toEqual(['kite-film', 'chai-loop', 'strings']);
  await as('kavya');
  await api.updateTheatre('musi', { name: 'Musi University', kind: 'university', about: '', city: '', visibility: 'members', needsInvite: false });
  await as('arjun'); // In the film club, which closes with its theatre.
  expect((await api.videos()).map((v) => v.id)).toContain('kite-film');
  await as('sara');
  expect((await api.videos()).map((v) => v.id)).toEqual(['chai-loop', 'strings']);
});

it('counts who comes back and who arrived from a shared link, for moderators only', async () => {
  await as('arjun');
  expect(await code(api.launchNumbers())).toBe('not_allowed');
  await as('kala_team');
  const before = await api.launchNumbers();
  await api.signIn('new@example.com', '/');
  await api.completeOnboarding({ role: 'enthusiast', displayName: 'New', username: 'newcomer', bio: '', city: '', showCity: false, disciplines: ['Music'], interests: ['a', 'b', 'c', 'd', 'e'], adult: true, terms: true });
  await api.recordArrival('challenge');
  await api.recordArrival('direct'); // Only the first answer counts.
  await api.recordVisit();
  now += 3 * DAY;
  await api.recordVisit(); await api.recordVisit();
  await as('kala_team');
  await api.recordVisit(); // Moderators aren't counted.
  const early = await api.launchNumbers();
  expect(early.viewers.joined).toBe(before.viewers.joined + 1);
  expect(early.viewers.back7).toEqual(before.viewers.back7); // Too soon to say.
  expect(early.shared).toEqual({ n: before.shared.n + 1, of: before.shared.of + 1 });
  now += 5 * DAY;
  expect((await api.launchNumbers()).viewers.back7).toEqual({ n: before.viewers.back7.n + 1, of: before.viewers.back7.of + 1 });
});

it('shows members news and activity from their own theatres, and what’s nearby', async () => {
  await as('ananya');
  const h = await api.happenings();
  expect(h.updates.map((u) => u.id)).toEqual(['u1', 'u2', 'u3']);
  expect(h.activity.every((x) => x.theatre?.id === 'musi' && x.person?.id !== 'ananya')).toBe(true);
  expect(h.around.some((x) => x.kind === 'theatre' && x.theatre?.id === 'drums')).toBe(true);
  expect(h.around.some((x) => x.theatre?.id === 'musi')).toBe(false);
  expect(await code(api.postUpdate({ kind: 'update', body: 'Hello', link: '' }, 'musi'))).toBe('not_allowed');
  await as('kavya');
  await api.postUpdate({ kind: 'update', body: 'Show on Friday', link: '' }, 'musi');
  expect(await code(api.postUpdate({ kind: 'news', body: 'A story', link: '' }))).toBe('invalid');
  expect(await code(api.postUpdate({ kind: 'news', body: 'A story', link: 'https://example.com' }))).toBe('not_allowed');
  await as('meher'); // Not a member.
  expect((await api.happenings()).updates.map((u) => u.id)).toEqual(['u2']);
});

it('gives a theatre clubs, a star and an audience’s choice', async () => {
  await as('ananya');
  const club = { name: 'Poetry Club', kind: 'group' as const, about: '', city: '', visibility: 'public' as const, needsInvite: false };
  const id = await api.createTheatre(club, 'musi');
  expect((await api.theatre('musi')).clubs.map((c) => c.id)).toContain(id);
  expect((await api.theatre(id)).partOf).toMatchObject({ id: 'musi', joined: true });
  await expect(api.createTheatre({ ...club, name: 'Haiku' }, id)).rejects.toMatchObject({ code: 'not_allowed' });
  await expect(api.createTheatre(club, 'drums')).rejects.toMatchObject({ code: 'not_allowed' });
  await expect(api.setStar('musi', { kind: 'work', id: 'poem' })).rejects.toMatchObject({ code: 'not_allowed' });
  expect((await api.theatre('musi')).loved.length).toBeGreaterThan(0);

  await as('imran'); // Joining a club joins its theatre.
  await api.joinTheatre(id);
  expect((await api.theatre('musi')).role).toBe('member');

  await as('kavya');
  await api.setStar('musi', { kind: 'work', id: 'poem' });
  expect(starOf(await api.theatre('musi'))).toMatchObject({ kind: 'work', work: { id: 'poem' } });
  await api.setStar('musi', { kind: 'challenge', id: 'lectures' });
  expect(starOf(await api.theatre('musi'))).toMatchObject({ kind: 'challenge', challenge: { id: 'lectures' } });
  await expect(api.setStar('musi', { kind: 'work', id: 'lotus' })).rejects.toMatchObject({ code: 'not_available' });
  await api.setTheatreRole('musi', 'ananya', 'removed'); // Ananya ran the club alone.
  expect((await api.theatre(id)).role).toBe('director');
  await api.updateTheatre('musi', { name: 'Musi University', kind: 'university', about: '', city: '', visibility: 'members', needsInvite: true });
  expect((await api.theatre(id)).visibility).toBe('members');
  await as('meher');
  expect((await api.theatres()).map((t) => t.id)).not.toContain(id);
  await as('kavya');
  await api.createTheatre(club);
  await api.releaseClub(id);
  expect(await api.theatre(id)).toMatchObject({ partOf: null, name: 'Poetry Club (2)' });
});

it('takes one vote each, keeps the result secret until voting closes, then names the audience’s choice', async () => {
  await as('imran');
  expect(await code(api.castVote('hyderabad', 'dusk'))).toBe('not_allowed'); // Their own.
  await api.castVote('hyderabad', 'monsoon'); await api.castVote('hyderabad', 'lane');
  expect(await api.challenge('hyderabad')).toMatchObject({ myVote: 'lane', voterCount: 5, voting: true, audience: [], featured: true, example: { id: 'monsoon' } });
  expect(await code(api.castVote('colour', 'chai'))).toBe('not_allowed');
  expect((await api.challenge('colour')).audience).toEqual([{ workId: 'weave', votes: 3 }]);
  expect((await api.winners()).map((w) => [w.work.id, w.votes, w.picked])).toEqual([['weave', 3, false], ['chai', null, true]]);
  expect((await api.profile('sara')).wins).toHaveLength(2);
  expect(await code(api.featureChallenge('lectures', true))).toBe('not_allowed');
  await as('kala_team');
  await api.featureChallenge('lectures', true);
  expect((await api.challenges()).filter((c) => c.featured).map((c) => c.id)).toEqual(['lectures']);
});

it('gives profiles roles, a spotlight of three, badges, and theatres only when shown', async () => {
  await as('imran');
  const arjun = await api.profile('arjun');
  expect(arjun.stageRoles).toEqual(['audience']);
  expect(arjun.badges).toContain('front_row');
  expect(arjun.spotlight.map((w) => w.id)).toEqual(['arches', 'dusk', 'veena']);
  expect(arjun.theatres.map((t) => t.id)).toEqual(['musi', 'musi-film']);
  expect((await api.profile('studio')).theatres).toEqual([]);
  expect((await api.profile('kavya')).theatres[0]).toMatchObject({ id: 'musi', role: 'director' });
  for (const id of ['dusk', 'chai', 'poem']) await api.setPinned(id, true);
  expect(await code(api.setPinned('veena', true))).toBe('not_allowed');
  await api.setPinned('chai', false);
  await api.setPinned('veena', true);
  expect(await api.mySpotlight()).toEqual(['dusk', 'poem', 'veena']);
});

it('keeps the artist’s meaning and other people’s views closed until someone says what they saw', async () => {
  await as('meher');
  let w = await api.work('monsoon');
  expect(w).toMatchObject({ hasMeaning: true, meaning: null, answered: false, myView: null, views: [], viewCount: 2 });
  expect(w.comments.some((c) => c.body.includes('forgiving'))).toBe(false);
  const before = w.commentCount;
  await api.shareView('monsoon', 'Two people sharing one umbrella too few.');
  expect(await code(api.shareView('monsoon', 'Again'))).toBe('invalid');
  w = await api.work('monsoon');
  expect(w.meaning).toContain('second umbrella');
  expect(w.views).toHaveLength(2);
  expect(w.commentCount).toBe(before);
  await as('ananya');
  expect((await api.work('monsoon')).views).toHaveLength(3);
  expect(await code(api.shareView('monsoon', 'Mine'))).toBe('not_allowed');
  await as('meher');
  await api.deleteComment(w.myView!.id);
  expect((await api.work('monsoon')).meaning).toBeNull();
});

it('counts a feeling as one like, and tells the artist once', async () => {
  await as('meher');
  const before = (await api.work('monsoon')).likeCount;
  await api.setFeeling('monsoon', 'calm');
  await api.setFeeling('monsoon', 'moved');
  expect(await api.work('monsoon')).toMatchObject({ likeCount: before + 1, liked: true, feeling: 'moved' });
  await as('ananya');
  expect((await api.notifications()).filter((n) => n.kind === 'like').flatMap((n) => n.actors).filter((a) => a.id === 'meher')).toHaveLength(1);
  await as('meher');
  await api.setFeeling('monsoon', null);
  expect(await api.work('monsoon')).toMatchObject({ likeCount: before, liked: false, feeling: null });
});

it('opens the meaning after a feeling alone, and tells only the artist who felt it', async () => {
  await as('meher');
  await api.setLiked('monsoon', true);
  expect((await api.work('monsoon')).answered).toBe(false); // A plain like isn't an answer.
  await api.setFeeling('monsoon', 'calm');
  const w = await api.work('monsoon');
  expect(w).toMatchObject({ answered: true, myView: null, felt: [] });
  expect(w.meaning).toBeTruthy();
  expect(w.views.every((v) => v.feeling === null)).toBe(true);
  await as('ananya');
  expect((await api.work('monsoon')).felt.find((f) => f.person.id === 'meher')).toMatchObject({ feeling: 'calm' });
  await as('meher');
  await api.shareView('monsoon', 'Home');
  await as('ananya');
  const mine = await api.work('monsoon');
  expect(mine.felt.some((f) => f.person.id === 'meher')).toBe(false);
  expect(mine.views.find((v) => v.authorId === 'meher')).toMatchObject({ feeling: 'calm', body: 'Home' });
});

it('suggests three people or places that fit, with a hello that can be sent', async () => {
  await as('ananya');
  const three = await api.suggestions();
  expect(three).toHaveLength(3);
  expect(three.some((s) => s.kind === 'theatre')).toBe(true);
  const s = three.find((x) => x.kind === 'person')!;
  if (s.kind !== 'person') return;
  expect(s.person.connection).toBe('none');
  await api.requestConnection(s.person.id, { reason: s.reason, note: s.hello });
  expect((await api.suggestions()).some((x) => x.kind === 'person' && x.person.id === s.person.id)).toBe(false);
});

it('puts a second name on a work only after they say yes', async () => {
  await as('ananya');
  expect(await api.work('film')).toMatchObject({ askedToMake: true, makers: [], isMaker: false });
  await api.answerMaker('film', true);
  expect(await api.work('film')).toMatchObject({ askedToMake: false, isMaker: true, makers: [{ id: 'ananya' }] });
  expect((await api.profile('ananya')).works.map((w) => w.id)).toContain('film');
  expect(await code(api.shareView('film', 'Mine too'))).toBe('not_allowed');
  await api.removeMaker('film', 'ananya');
  expect((await api.work('film')).makers).toEqual([]);
});

it('lets members add to their theatre’s collection, and directors make a showcase of it', async () => {
  await as('kavya');
  const c = await api.createCollection({ title: 'Ours', description: '', isPublic: false, theatreId: 'musi' }, 'monsoon');
  expect(await api.collection(c)).toMatchObject({ isPublic: true, theatre: { id: 'musi' }, addedBy: { monsoon: { id: 'kavya' } } });
  const today = new Date(now).toISOString();
  const boss = (await api.theatre('musi')).people.find((p) => p.role === 'director')!.person.id, member = (await api.theatre('musi')).people.find((p) => p.role === 'member' && p.person.id !== 'kavya')!.person.id;
  await as(member);
  await api.setInCollection(c, 'poem', true);
  expect(await code(api.setInCollection(c, 'monsoon', false))).toBe('not_allowed');
  const show = { title: 'Ours, on the wall', statement: '', opensAt: today, closesAt: null, rooms: [{ workId: 'monsoon', label: 'First' }, { workId: 'poem', label: '' }] };
  expect(await code(api.saveShowcase('musi', show))).toBe('not_allowed');
  await as(boss);
  const id = await api.saveShowcase('musi', show);
  expect((await api.showcase(id)).rooms.map((r) => r.work.id)).toEqual(['monsoon', 'poem']);
  expect((await api.showcases())[0]).toMatchObject({ id, state: 'open' });
  expect((await api.work('monsoon')).showcases.map((s) => s.id)).toContain(id);
});

it('finds works by mood, and keeps the unanswered ones findable', async () => {
  await as('meher');
  const all = await api.discoverWorks({ q: '#monsoon' }), fresh = await api.discoverWorks({ mood: 'new' });
  expect(all.length).toBeGreaterThan(0);
  expect(fresh.every((w) => w.mood === null)).toBe(true);
  for (const mood of ['calm', 'moved', 'smile', 'create', 'think'] as const) expect((await api.discoverWorks({ mood })).every((w) => w.mood === mood)).toBe(true);
  const w = fresh[0]!.id;
  await api.setFeeling(w, 'create');
  expect((await api.work(w)).mood).toBe('create');
});

it('puts works at a theatre’s places', async () => {
  expect((await api.place('oat')).works.map((w) => w.id).sort()).toEqual(['dancer', 'kites']);
  await as('kavya');
  const boss = (await api.theatre('musi')).people.find((p) => p.role === 'director')!.person.id;
  const music = await api.places('musi', { discipline: 'Music' });
  expect(music).toHaveLength((await api.places('musi')).length);
  expect(music.find((p) => p.id === 'oat')).toMatchObject({ count: 0, latest: [] });
  await as((await api.theatre('musi')).people.find((p) => p.role === 'member')!.person.id);
  const id = await api.savePlace('musi', { name: 'Canteen' });
  expect(await api.savePlace('musi', { name: 'canteen' })).toBe(id);
  expect(await code(api.deletePlace(id))).toBe('not_allowed');
  await as(boss);
  await api.savePlace('musi', { name: 'Old canteen', x: 0.2, y: 0.3 }, id);
  expect((await api.places('musi')).find((p) => p.id === id)).toMatchObject({ name: 'Old canteen', x: 0.2, count: 0 });
  await api.deletePlace('oat');
  expect((await api.work('dancer')).place).toBeNull();
});

it('suspends, hears an appeal, and brings everything back', async () => {
  await as('kala_team');
  await api.suspend('ravi', { reason: 'spam', note: 'Too many.', days: 7 });
  await as('ananya');
  expect(await code(api.profile('ravi'))).toBe('not_available');
  await as('ravi');
  expect((await api.session())!.suspended).toBe(true);
  expect(await code(api.setLiked('dusk', true))).toBe('not_allowed');
  await api.appeal((await api.standing()).decisions[0]!.id, 'They were invitations.');
  await as('kala_team');
  const a = (await api.desk()).appeals[0]!;
  expect(await code(api.decideAppeal(a.id, true, 'Yes.'))).toBe('not_allowed');
  await as('asha');
  await api.decideAppeal(a.id, true, 'Yes.');
  await as('ananya');
  expect((await api.profile('ravi')).username).toBe('ravi');
});

it('stops someone from posting while they can still look', async () => {
  await as('kala_team');
  await api.suspend('ravi', { reason: 'spam', note: 'Too many.', days: 3, scope: 'posting' });
  await as('ravi');
  expect((await api.session())!.suspended).toBe(false);
  expect(await code(api.addComment('dusk', 'Hi'))).toBe('not_allowed');
  await api.setLiked('dusk', true);
  await api.setChoice('usage', true, 'Count me.');
  expect((await api.session())!.countUse).toBe(true);
});

it('holds work reported for nudity, and keeps removed comments for an appeal', async () => {
  await as('meher');
  await api.report('work', 'dusk', { reason: 'sexual', note: '' });
  expect(await code(api.work('dusk'))).toBe('not_available');
  await as('kala_team');
  const r = (await api.reports())[0]!;
  expect(r).toMatchObject({ held: true, targetId: 'dusk' });
  await api.resolveReport(r.id, 'dismiss');
  await as('meher');
  expect((await api.work('dusk')).id).toBe('dusk');
  expect(await code(api.decisionLog())).toBe('not_allowed');
});

it('knows a new member’s first steps from what they did', async () => {
  await as('ananya');
  const before = await api.guide(), id = before.at.feel!;
  await api.setFeeling(id, 'calm');
  const after = await api.guide();
  expect(after.done).toContain('feel');
  expect(after.at.feel).not.toBe(id);
});

it('takes events from directors, and people who are going', async () => {
  const api = createDemoApi(memoryStore());
  await api.actAs('ananya');
  const [first] = (await api.events()).filter((e) => e.id === 'e1');
  expect(first).toMatchObject({ going: true, canManage: false, goingCount: 3, theatre: { id: 'musi-dance' } });
  await api.setGoing('e1', false);
  expect((await api.events('musi')).find((e) => e.id === 'e1')).toMatchObject({ going: false, goingCount: 2 });
  await expect(api.callOffEvent('e1', true)).rejects.toThrow('director');
});
