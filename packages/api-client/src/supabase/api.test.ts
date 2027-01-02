/** Runs against a local Supabase: `npx supabase start`, then `pnpm test:database`. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { KalaError } from '@kala/types';
import type { KalaApi, NewWork } from '../contract';
import { createSupabaseApi } from './api';

const { SUPABASE_TEST_URL: url = '', SUPABASE_TEST_KEY: key = '', SUPABASE_TEST_SECRET: secret = '' } = process.env;
const separate = { auth: { persistSession: false, autoRefreshToken: false } };
type Person = { id: string; name: string; db: SupabaseClient; api: KalaApi };
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: KalaError) => e.code ?? e.message);
const ask = { reason: 'I like your work' as const, note: '' };
const jpg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' });
const open = (u: string) => fetch(u).then((r) => r.status);

describe.skipIf(!url)('Supabase', () => {
  const root = url ? createClient(url, secret, separate) : (null as never);
  const stamp = Date.now().toString(36);
  let ana: Person, ben: Person, cy: Person, mod: Person, visitor: KalaApi, visitorDb: SupabaseClient;

  async function join(name: string, more: { city?: string; showCity?: boolean; onboard?: boolean; role?: 'enthusiast' } = {}): Promise<Person> {
    const email = `${name}-${stamp}@example.com`, password = `pw-${stamp}-${name}`, username = `${name}_${stamp}`;
    const { data, error } = await root.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const db = createClient(url, key, separate);
    await db.auth.signInWithPassword({ email, password });
    const api = createSupabaseApi(url, key, { siteUrl: 'http://localhost:5173', client: db });
    if (more.onboard !== false) await api.completeOnboarding({
      role: more.role ?? 'artist', displayName: name, username, bio: '', city: more.city ?? 'Hyderabad', showCity: more.showCity ?? true,
      disciplines: ['Photography'], interests: ['Ink', 'Folk', 'Monsoon', 'Colour', 'Nature'], adult: true, terms: true,
    });
    return { id: data.user!.id, name: username, db, api };
  }
  const share = (p: Person, title = 'Rain', tags = ['monsoon']) => p.api.createWork({ title, description: '', discipline: 'Photography', tags, noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10 });

  beforeAll(async () => {
    [ana, ben, cy, mod] = await Promise.all([join('ana'), join('ben'), join('cy', { showCity: false }), join('mod')]);
    await root.from('admins').insert({ user_id: mod.id });
    visitorDb = createClient(url, key, separate);
    visitor = createSupabaseApi(url, key, { siteUrl: '', client: visitorDb });
  }, 30000);

  it('lets visitors look at public pages but change nothing', async () => {
    const id = await share(ana);
    const w = await visitor.work(id);
    expect(w.title).toBe('Rain');
    expect(await open(w.mediaUrl!)).toBe(200);
    expect(await code(visitor.setLiked(id, true))).toBe('not_allowed');
    expect(await code(visitor.home())).toBe('not_allowed');
    expect((await visitorDb.from('notifications').select()).error).toBeTruthy();
  });

  it('takes files before the words, and keeps them private until the work is shared', async () => {
    const fields = { title: 'Early', description: '', discipline: 'Photography' as const, tags: [], noAiTraining: true, ownershipConfirmed: true as const, file: jpg, thumb: jpg, width: 10, height: 10 };
    const sent = await ana.api.sendFile(fields), opens = async (p: Person) => !!(await p.db.storage.from('works').createSignedUrl(sent.mediaPath, 60)).data?.signedUrl;
    expect([await opens(ana), await opens(ben)]).toEqual([true, false]);
    expect(await code(ana.api.createWork({ ...fields, title: '', sent }))).toBe('invalid');
    expect(await opens(ana)).toBe(true); // Kept for another try.
    expect(await ana.api.createWork({ ...fields, sent, meaning: 'Rain' })).toBe(sent.id);
    expect(await ana.api.createWork({ ...fields, sent, meaning: 'Rain' })).toBe(sent.id); // The first answer got lost on the way.
    expect(await code(ben.api.createWork({ ...fields, sent }))).not.toBe('ok');
    await ana.api.dropFile(sent); await ben.api.dropFile(sent).catch(() => {});
    expect(await open((await ben.api.work(sent.id)).mediaUrl!)).toBe(200);
    const unused = await ana.api.sendFile(fields);
    await ana.api.dropFile(unused);
    expect((await ana.db.storage.from('works').createSignedUrl(unused.mediaPath, 60)).data?.signedUrl).toBeFalsy();
  });

  it('refuses what the app would never send', async () => {
    const id = await share(ana), from = (p: Person, t: string) => p.db.from(t);
    expect((await from(ben, 'works').update({ title: 'Mine now' }).eq('id', id).select()).data).toEqual([]);
    expect((await from(ben, 'works').delete().eq('id', id).select()).data).toEqual([]);
    expect((await from(ana, 'works').update({ hidden: false }).eq('id', id)).error).toBeTruthy();
    expect((await from(ana, 'works').update({ created_at: '2030-01-01' }).eq('id', id)).error).toBeTruthy();
    expect((await from(ben, 'likes').insert({ work_id: id, user_id: cy.id })).error).toBeTruthy();
    expect((await from(ben, 'admins').insert({ user_id: ben.id })).error).toBeTruthy();
    expect((await from(ben, 'profiles').update({ is_founding: true }).eq('id', ben.id)).error).toBeTruthy();
    for (const t of ['admins', 'connections', 'reports', 'moderation_actions', 'ranking_weights']) expect((await from(ben, t).select()).error, t).toBeTruthy();
    expect((await from(ben, 'profiles').select('city')).error).toBeTruthy();
    expect(await code(ben.api.reports())).toBe('not_allowed');
    expect(await code(ben.api.setFeatured(id, true))).toBe('not_allowed');
    expect((await ben.db.storage.from('works').upload(`${ana.id}/x.jpg`, jpg)).error).toBeTruthy();
    expect((await ben.db.storage.from('works').remove([`${ana.id}/${id}.jpg`])).data).toEqual([]);
    expect(await open((await visitor.work(id)).mediaUrl!)).toBe(200);
  });

  it('needs onboarding before anyone can post', async () => {
    const half = await join('half', { onboard: false });
    expect((await half.api.session())!.onboarded).toBe(false);
    expect(await code(half.api.createCollection({ title: 'x', description: '', isPublic: true }))).toBe('not_allowed');
    expect(await code(half.api.completeOnboarding({ role: 'artist', displayName: 'H', username: ana.name, bio: '', city: '', showCity: true, disciplines: ['Music'], interests: ['a', 'b', 'c', 'd', 'e'], adult: true, terms: true }))).toBe('username_taken');
    expect(await half.api.usernameAvailable(ana.name)).toBe(false);
  });

  it('keeps private collections private and ranks the rest', async () => {
    const ids = [await share(ana, 'One'), await share(ana, 'Two'), await share(ana, 'Three')];
    const mine = await ben.api.createCollection({ title: 'Secret', description: '', isPublic: false }, ids[0]);
    for (const id of ids.slice(1)) await ben.api.setInCollection(mine, id, true);
    await ben.api.setInCollection(mine, ids[1]!, true); // Twice is fine.
    expect(await code(ana.api.collection(mine))).toBe('not_available');
    expect(await code(visitor.collection(mine))).toBe('not_available');
    expect((await ana.db.from('collection_items').select().eq('collection_id', mine)).data).toEqual([]);
    expect((await ana.api.notifications()).some((n) => n.kind === 'collect')).toBe(false);
    await ben.api.reorderCollection(mine, [ids[2]!, ids[0]!, ids[1]!]);
    expect((await ben.api.collection(mine)).works.map((w) => w.title)).toEqual(['Three', 'One', 'Two']);
    expect(await code(ben.api.reorderCollection(mine, [ids[0]!]))).toBe('invalid');
    expect(await code(ana.api.reorderCollection(mine, ids))).toBe('not_available');
    await ana.api.deleteWork(ids[0]!);
    expect((await ben.api.collection(mine)).works.map((w) => w.title)).toEqual(['Three', 'Two']);
    await ben.api.updateCollection(mine, { title: 'Open now', description: '', isPublic: true });
    expect((await visitor.collection(mine)).count).toBe(2);
  });

  it('never reveals a hidden city', async () => {
    expect((await ana.api.profile(cy.name)).city).toBe('');
    expect((await cy.api.profile(cy.name)).city).toBe('Hyderabad');
    expect((await ana.api.discoverArtists({ q: cy.name })).flatMap((a) => a.reasons).join()).not.toMatch(/Hyderabad/);
    expect(await ana.api.discoverArtists({ q: cy.name, city: 'Hyderabad' })).toHaveLength(0);
  });

  it('recommends with reasons, and notifies about likes, follows and replies', async () => {
    const w = await share(ana, 'Lane', ['monsoon', 'colour']);
    const people = await ben.api.discoverArtists({});
    expect(people.map((p) => p.id)).not.toContain(ben.id);
    expect(people.map((p) => p.id)).not.toContain(mod.id);
    expect(people.find((p) => p.id === ana.id)!.reasons.length).toBeGreaterThan(0);
    const listed = (await ben.api.discoverWorks({ q: '#mons' })).find((x) => x.id === w)!;
    expect(listed.reason).toBeTruthy();
    expect(await open(listed.thumbUrl!)).toBe(200);
    await ben.api.setLiked(w, true); await cy.api.setLiked(w, true); await ben.api.setFollowing(ana.id, true);
    await ben.api.addComment(w, 'Lovely');
    const c = (await ana.api.work(w)).comments[0]!;
    await ana.api.addComment(w, 'Thank you', c.id);
    expect(await code(ben.api.addComment(w, 'x', (await ana.api.work(w)).comments[0]!.replies[0]!.id))).toBe('invalid');
    const told = await ana.api.notifications();
    expect(told.find((n) => n.kind === 'like' && n.work?.id === w)!.actors).toHaveLength(2);
    expect((await ben.api.notifications()).some((n) => n.kind === 'comment' && n.text === 'Thank you')).toBe(true);
    expect((await ana.api.badges()).notifications).toBe(told.length);
    await ana.api.markNotificationsRead();
    expect((await ana.api.badges()).notifications).toBe(0);
    expect((await ben.api.home()).following.map((x) => x.id)).toContain(w);
    expect(await ben.api.cities()).toContain('Hyderabad');
    expect((await ben.api.discoverCollections({})).length).toBeGreaterThanOrEqual(0);
  });

  it('connects people, and keeps a decline private', async () => {
    await cy.api.requestConnection(ana.id, ask);
    const [req] = (await ana.api.connections()).incoming;
    await ana.api.respondConnection(req!.id, false);
    expect((await cy.api.connections()).outgoing).toHaveLength(1);
    expect((await cy.api.profile(ana.name)).connection).toBe('outgoing');
    expect(await code(cy.api.requestConnection(ana.id, ask))).toBe('already_requested');
    await cy.api.removeConnection(req!.id);
    expect((await cy.api.connections()).outgoing).toHaveLength(0);
    expect(await code(cy.api.requestConnection(ana.id, ask))).toBe('too_soon');
    await root.from('connections').update({ responded_at: '2026-01-01', created_at: '2026-01-01' }).eq('id', req!.id);
    expect(await code(cy.api.requestConnection(ana.id, ask))).toBe('ok');
    await ana.api.requestConnection(cy.id, ask); // Both asked.
    expect((await cy.api.connections()).connected.map((c) => c.person.id)).toEqual([ana.id]);
    await ben.api.requestConnection(ana.id, ask); await ben.api.requestConnection(cy.id, ask);
    await ana.api.respondConnection((await ana.api.connections()).incoming[0]!.id, true);
    expect((await ben.api.profile(cy.name)).mutuals.map((m) => m.id)).toEqual([ana.id]);
  });

  it('blocks both ways, files included', async () => {
    const dan = await join('dan'), w = await share(dan, 'Dan’s'), path = `${dan.id}/${w}.jpg`;
    await ben.api.setFollowing(dan.id, true);
    expect((await ben.db.storage.from('works').createSignedUrl(path, 60)).data?.signedUrl).toBeTruthy();
    await dan.api.setBlocked(ben.id, true);
    expect((await dan.api.blocked()).map((p) => p.id)).toEqual([ben.id]);
    expect(await code(ben.api.work(w))).toBe('not_available');
    expect(await code(ben.api.profile(dan.name))).toBe('not_available');
    expect(await code(dan.api.profile(ben.name))).toBe('not_available');
    expect((await ben.db.from('works').select().eq('id', w)).data).toEqual([]);
    expect((await ben.db.storage.from('works').createSignedUrl(path, 60)).error).toBeTruthy();
    expect(await code(ben.api.requestConnection(dan.id, ask))).toBe('not_available');
    expect((await dan.api.profile(dan.name)).followerCount).toBe(0);
    expect(await code(ben.api.setBlocked(mod.id, true))).toBe('not_allowed');
    await dan.api.setBlocked(ben.id, false);
    expect(await code(ben.api.work(w))).toBe('ok');
  });

  it('hides reported work, tells both people and records the decision', async () => {
    const w = await share(ana, 'Reported');
    await ben.api.report('work', w, { reason: 'stolen', note: 'Mine' });
    const r = (await mod.api.reports()).find((x) => x.targetId === w)!;
    expect([r.severity, r.overdue]).toEqual(['high', false]);
    await mod.api.resolveReport(r.id, 'hide');
    expect(await code(ben.api.work(w))).toBe('not_available');
    expect((await ana.api.work(w)).hidden).toBe(true);
    expect((await ana.api.notifications())[0]!.kind).toBe('content_hidden');
    expect((await ben.api.notifications())[0]!.kind).toBe('report_outcome');
    expect((await root.from('moderation_actions').select().eq('target_id', w)).data).toHaveLength(1);
  });

  describe('theatres', () => {
    const soon = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
    const words = (p: Person, more: Partial<NewWork> = {}) => p.api.createWork({ title: 'Lines', description: '', discipline: 'Literature and poetry', tags: [], noAiTraining: true, ownershipConfirmed: true, body: 'First line', file: null, thumb: null, width: 800, height: 800, ...more });
    const theatre = (p: Person, name: string, more = {}) => p.api.createTheatre({ name: `${name} ${stamp}`, kind: 'university', about: '', city: '', visibility: 'public', needsInvite: false, ...more });
    const challenge = { title: 'Rain', brief: '', disciplines: [], openToAll: false, minutes: 10, needs: 'A phone', startsAt: soon(-1), endsAt: soon(24) };

    it('shows events to those who can look, and never who is going', async () => {
      const gia = await join('gia');
      const t = await theatre(gia, 'Gather', { visibility: 'members' }), pub = await theatre(gia, 'Open house'), f = { title: ' Open mic ', about: '', place: 'Main gate', startsAt: soon(30) };
      const club = await gia.api.createTheatre({ name: `Mic club ${stamp}`, kind: 'group', about: '', city: '', visibility: 'public', needsInvite: false }, pub);
      const inside = await gia.api.saveEvent(t, f), e = await gia.api.saveEvent(club, f), ids = async (a: typeof gia.api, id?: string) => (await a.events(id)).map((x) => x.id);
      expect([(await ids(gia.api)).includes(inside), (await ids(ben.api)).includes(inside), (await ids(visitor)).includes(inside), (await ids(visitor)).includes(e)]).toEqual([true, false, false, true]);
      expect(await ids(ben.api, pub)).toEqual([e]); // A club's events show in its theatre.
      expect(await code(ben.api.setGoing(inside, true))).toBe('not_available');
      expect(await code(visitor.setGoing(e, true))).not.toBe('ok');
      await ben.api.setGoing(e, true); await ben.api.setGoing(e, true);
      const seen = (await cy.api.events(club))[0]!;
      expect(seen).toMatchObject({ title: 'Open mic', goingCount: 1, going: false, canManage: false });
      expect(JSON.stringify(seen)).not.toContain(ben.id);
      for (const table of ['events', 'event_goers']) expect((await ben.db.from(table).select()).error).toBeTruthy();
      expect([await code(ben.api.saveEvent(club, f)), await code(ben.api.saveEvent(club, f, e)), await code(ben.api.callOffEvent(e, true)), await code(gia.api.saveEvent(t, f, e))]).toEqual(['not_allowed', 'not_allowed', 'not_allowed', 'not_available']);
      expect((await gia.db.rpc('save_event', { theatre: club, new_title: 'x', new_about: '', new_place: 'y', new_starts_at: soon(-2) })).error).toBeTruthy();
      await gia.api.callOffEvent(e, true);
      expect([(await ben.api.events(club))[0]?.calledOff, await ids(cy.api, club), await code(cy.api.setGoing(e, true))]).toEqual([true, [], 'not_available']);
      await gia.api.callOffEvent(e, false); await ben.api.setGoing(e, false);
      expect((await cy.api.events(club))[0]).toMatchObject({ calledOff: false, goingCount: 0 });
      await gia.api.deleteTheatre(club);
      expect(await ids(gia.api, club)).toEqual([]);
      expect(JSON.parse(await gia.api.exportData())).toHaveProperty('eventsGoing');
    });

    it('keeps everything in a members-only theatre inside, files included', async () => {
      const t = await theatre(ana, 'Closed', { visibility: 'members' }), id = await share(ana, 'x').then(() => ana.api.createWork({ title: 'Inside', description: '', discipline: 'Photography', tags: ['secrettag'], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 9, height: 9, theatreId: t }));
      await ana.api.createChallenge(challenge, t);
      expect((await ana.api.work(id)).membersOnly).toBe(true);
      const col = await ana.api.createCollection({ title: 'Open list', description: '', isPublic: true }, id);
      for (const who of [ben.api, visitor]) {
        const page = await who.theatre(t);
        expect([page.canWatch, page.works, page.people, page.challenges, page.covers, page.inviteCode]).toEqual([false, [], [], [], [], null]);
        expect(await code(who.work(id))).toBe('not_available');
        expect((await who.collection(col)).works).toEqual([]);
        expect((await who.profile(ana.name)).works.map((w) => w.id)).not.toContain(id);
        expect((await who.profile(ana.name)).theatres.map((x) => x.id)).not.toContain(t);
        expect((await who.challenges()).map((c) => c.theatreId)).not.toContain(t);
      }
      expect((await ben.api.discoverWorks({ q: '#secrettag' }))).toEqual([]);
      expect((await ben.db.storage.from('works').createSignedUrl(`${ana.id}/${id}.jpg`, 60)).data?.signedUrl).toBeFalsy();
      expect((await ben.db.from('works').select().eq('id', id)).data).toEqual([]);
      expect((await ben.db.from('theatre_members').select().eq('theatre_id', t)).data).toEqual([]);
      expect(await code(ben.api.setLiked(id, true))).toBe('not_allowed');
      expect(await code(ben.api.addComment(id, 'hi'))).toBe('not_allowed');
      expect(await code(words(ben, { interpretsId: id }))).toBe('not_available');
      expect(await code(ben.api.report('work', id, { reason: 'spam', note: '' }))).toBe('not_available');
      expect(await code(words(ben, { theatreId: t }))).toBe('not_allowed');
      await ben.api.joinTheatre(t);
      expect(await open((await ben.api.work(id)).mediaUrl!)).toBe(200);
      expect((await ben.api.home()).fromTheatres.map((w) => w.id)).toContain(id);
      await ben.api.leaveTheatre(t);
      expect(await code(ben.api.work(id))).toBe('not_available');
      // Opening up, or closing for good, never exposes what was shared in confidence.
      await ana.api.updateTheatre(t, { name: `Closed ${stamp}`, kind: 'university', about: '', city: '', visibility: 'public', needsInvite: false });
      expect(await code(ben.api.work(id))).toBe('not_available');
      await ana.api.deleteTheatre(t);
      expect(await code(ben.api.work(id))).toBe('not_available');
      expect((await ana.api.work(id)).theatre).toBeNull();
    });

    it('covers earlier work when a public theatre closes to outsiders', async () => {
      const f = { name: `Turning ${stamp}`, kind: 'arts' as const, about: '', city: '', needsInvite: false }, t = await ana.api.createTheatre({ ...f, visibility: 'public' }), id = await words(ana, { theatreId: t });
      expect((await visitor.work(id)).theatre!.name).toBe(f.name);
      await ana.api.updateTheatre(t, { ...f, visibility: 'members' });
      await ana.api.updateWork(id, { title: 'Lines', description: '', discipline: 'Literature and poetry', tags: [], noAiTraining: true, body: 'x', membersOnly: false });
      expect(await code(visitor.work(id))).toBe('not_available');
      await ana.api.deleteTheatre(t);
      expect(await code(visitor.work(id))).toBe('not_available');
    });

    it('gives directors, and nobody else, the run of their theatre', async () => {
      const t = await theatre(ana, 'Run'), row = (role: string) => ({ theatre_id: t, user_id: ben.id, role });
      expect(await code(theatre(ben, 'RUN'))).toBe('invalid');
      expect((await ben.db.from('theatre_members').insert(row('director'))).error).toBeTruthy();
      await ben.api.joinTheatre(t);
      expect((await ben.db.from('theatre_members').update({ role: 'director' }).eq('theatre_id', t)).error).toBeTruthy();
      expect(await code(ben.api.setTheatreRole(t, ana.id, 'removed'))).toBe('not_allowed');
      expect(await code(ben.api.createChallenge(challenge, t))).toBe('not_allowed');
      expect(await code(ana.api.createChallenge(challenge))).toBe('not_allowed');
      await ben.api.updateTheatre(t, { name: 'Mine', kind: 'group', about: '', city: '', visibility: 'public', needsInvite: false });
      await ben.api.deleteTheatre(t);
      expect((await ana.api.theatre(t)).name).toBe(`Run ${stamp}`);
      expect((await ben.db.from('theatres').select('invite_code')).error).toBeTruthy();
      const id = await words(ben, { theatreId: t });
      expect(await code(ben.api.setPicked(id, true))).toBe('not_allowed');
      expect((await ben.db.from('works').update({ picked: true }).eq('id', id)).error).toBeTruthy();
      await ana.api.setPicked(id, true);
      expect((await ben.api.notifications())[0]).toMatchObject({ kind: 'picked', text: `Run ${stamp}` });
      expect(await code(ana.api.leaveTheatre(t))).toBe('not_allowed');
      await ana.api.setTheatreRole(t, ben.id, 'director');
      await ana.api.leaveTheatre(t);
      expect((await ben.api.theatre(t)).people.map((p) => [p.person.id, p.role])).toEqual([[ben.id, 'director']]);
      expect((await visitor.theatre(t)).people).toEqual([]);
      await ana.api.joinTheatre(t);
      await ben.api.setTheatreRole(t, ana.id, 'removed');
      expect(await code(ana.api.leaveTheatre(t))).toBe('ok');
      expect(await code(ana.api.joinTheatre(t))).toBe('not_allowed');
    });

    it('asks for the invite link when a theatre wants one', async () => {
      const t = await theatre(ana, 'Invited', { needsInvite: true }), invite = (await ana.api.theatre(t)).inviteCode!;
      expect((await ben.api.theatre(t)).inviteCode).toBeNull();
      expect(await code(ben.api.joinTheatre(t))).toBe('not_allowed');
      expect(await code(ben.api.joinTheatre(t, invite))).toBe('ok');
      expect((await ben.api.theatre(t)).role).toBe('member');
    });

    it('takes challenge entries from the right people, while it runs', async () => {
      const t = await theatre(ana, 'Programme'), c = await ana.api.createChallenge({ ...challenge, disciplines: ['Literature and poetry'] }, t);
      const planned = await ana.api.createChallenge({ ...challenge, startsAt: soon(5) }, t), ended = await ana.api.createChallenge({ ...challenge, startsAt: soon(-5), endsAt: soon(-1) }, t);
      expect(await code(ben.api.challenge(planned))).toBe('not_available');
      expect((await visitor.challenge(c)).canEnter).toBe(false);
      expect(await code(words(ben, { challengeId: c }))).toBe('not_allowed');
      await ana.api.updateChallenge(c, { ...challenge, openToAll: true, disciplines: ['Literature and poetry'] });
      const id = await words(ben, { challengeId: c });
      expect((await visitor.challenge(c)).works.map((w) => [w.id, w.theatreId])).toEqual([[id, t]]);
      expect(await code(words(ben, { challengeId: c, discipline: 'Music' }))).toBe('invalid');
      expect(await code(words(ana, { challengeId: ended }))).toBe('not_allowed');
      const all = await mod.api.createChallenge(challenge);
      expect((await cy.api.home()).challenges.map((x) => x.id)).toContain(all);
      expect((await cy.api.home()).challenges.map((x) => x.id)).not.toContain(c);
      await mod.api.deleteChallenge(all);
    });

    it('links an interpretation to its original, credits both, and lets the original’s maker unlink it', async () => {
      const original = await share(ana, 'Photo'), answer = await words(ben, { interpretsId: original });
      expect((await visitor.work(original)).interpretations.map((w) => w.id)).toEqual([answer]);
      expect((await visitor.work(answer)).original!.owner.id).toBe(ana.id);
      expect((await ana.api.notifications())[0]).toMatchObject({ kind: 'interpretation', text: 'Photo' });
      expect(await code(words(ana, { interpretsId: original }))).toBe('not_allowed');
      expect(await code(cy.api.unlinkInterpretation(answer))).toBe('not_allowed');
      await ana.api.unlinkInterpretation(answer);
      expect((await visitor.work(original)).interpretations).toEqual([]);
      expect((await visitor.work(answer)).body).toBe('First line');
      expect(await code(words(ben, { body: ' ' }))).toBe('invalid');
    });

    it('hides a reported theatre, and only moderators name founding creators', async () => {
      const t = await theatre(cy, 'Fake');
      await ben.api.report('theatre', t, { reason: 'spam', note: '' });
      const r = (await mod.api.reports()).find((x) => x.targetId === t)!;
      expect([r.owner.id, r.excerpt]).toEqual([cy.id, `Fake ${stamp}`]);
      await mod.api.resolveReport(r.id, 'hide');
      expect(await code(ben.api.theatre(t))).toBe('not_available');
      expect((await cy.api.theatre(t)).hidden).toBe(true);
      expect(await code(ben.api.setFounding(ben.id, true))).toBe('not_allowed');
      await mod.api.setFounding(ben.id, true);
      expect((await visitor.profile(ben.name)).isFounding).toBe(true);
    });
  });

  describe('messages', () => {
    const befriend = async (a: Person, b: Person) => { await a.api.requestConnection(b.id, ask); await b.api.requestConnection(a.id, ask); };
    let fay: Person, gus: Person, hal: Person;
    beforeAll(async () => { [fay, gus, hal] = await Promise.all([join('fay'), join('gus'), join('hal')]); await befriend(fay, gus); }, 30000);

    it('stay between two connected people', async () => {
      expect(await code(hal.api.sendMessage(fay.id, 'Hi'))).toBe('not_allowed');
      expect((await fay.api.conversations()).map((c) => [c.person.id, c.last, c.canSend])).toEqual([[gus.id, null, true]]);
      await fay.api.sendMessage(gus.id, ' One '); await gus.api.sendMessage(fay.id, 'Two'); await fay.api.sendMessage(gus.id, 'Three');
      expect((await gus.api.badges()).messages).toBe(1);
      const c = await gus.api.conversation(fay.name, 2);
      expect([c.hasMore, c.messages.map((m) => [m.mine, m.body])]).toEqual([true, [[true, 'Two'], [false, 'Three']]]);
      expect((await gus.api.conversations())[0]).toMatchObject({ unread: 2, last: { body: 'Three', mine: false } });
      await gus.api.markConversationRead(fay.id);
      expect((await gus.api.badges()).messages).toBe(0);
      expect((await fay.api.badges()).messages).toBe(1);
      expect(await code(fay.api.sendMessage(gus.id, '  '))).toBe('invalid');
      // Nobody else can read them: not another member, a moderator or a visitor, and not straight from the table.
      expect((await hal.api.conversation(fay.name, 60)).messages).toEqual([]);
      expect((await mod.api.conversation(fay.name, 60)).messages).toEqual([]);
      for (const db of [fay.db, hal.db, mod.db, visitorDb]) expect((await db.from('messages').select()).error).toBeTruthy();
      expect((await hal.db.from('messages').insert({ sender_id: fay.id, recipient_id: gus.id, body: 'Forged' })).error).toBeTruthy();
      expect(await code(visitor.conversations())).toBe('not_allowed');
      expect(await code(visitor.conversation(fay.name, 60))).toBe('not_allowed');
      expect(JSON.parse(await fay.api.exportData()).messagesSent.map((m: { body: string }) => m.body)).toEqual(['One', 'Three']);
    });

    it('can be reported by whoever received them, and moderators see just that one', async () => {
      await gus.api.sendMessage(fay.id, 'Something unkind');
      const bad = (await fay.api.conversation(gus.name, 60)).messages.at(-1)!;
      expect(await code(hal.api.report('message', bad.id, { reason: 'harassment', note: '' }))).toBe('not_available');
      expect(await code(gus.api.report('message', bad.id, { reason: 'harassment', note: '' }))).toBe('not_available');
      await fay.api.report('message', bad.id, { reason: 'harassment', note: '' });
      const r = (await mod.api.reports()).find((x) => x.targetId === bad.id)!;
      expect([r.excerpt, r.owner.id, r.targetType]).toEqual(['Something unkind', gus.id, 'message']);
      await mod.api.resolveReport(r.id, 'hide');
      expect((await gus.api.conversation(fay.name, 60)).messages.map((m) => m.body)).toEqual(['One', 'Two', 'Three']);
      expect((await gus.api.notifications())[0]).toMatchObject({ kind: 'content_hidden', text: expect.stringContaining('A message you sent') });
      expect((await fay.api.notifications())[0]!.kind).toBe('report_outcome');
    });

    it('stop when the connection ends, and disappear for both when someone blocks', async () => {
      await gus.api.sendMessage(fay.id, 'Unread');
      await fay.api.removeConnection((await fay.api.connections()).connected[0]!.id);
      expect(await code(fay.api.sendMessage(gus.id, 'Still there?'))).toBe('not_allowed');
      const c = await fay.api.conversation(gus.name, 60);
      expect([c.canSend, c.messages.length]).toEqual([false, 4]);
      await gus.api.setBlocked(fay.id, true);
      for (const [a, b] of [[fay, gus], [gus, fay]] as const) {
        expect(await a.api.conversations()).toEqual([]);
        expect(await code(a.api.conversation(b.name, 60))).toBe('not_available');
      }
      expect((await fay.api.badges()).messages).toBe(0);
      expect(await code(fay.api.sendMessage(gus.id, 'Hello?'))).toBe('not_allowed');
    });
  });

  it('plays shared videos to the people allowed to see them', async () => {
    const mp4 = new Blob([new Uint8Array(16)], { type: 'video/mp4' });
    const film = (p: Person, theatreId?: string) => p.api.createWork({ title: 'Film', description: '', discipline: 'Dance', tags: [], noAiTraining: true, ownershipConfirmed: true, file: mp4, thumb: null, width: 16, height: 9, seconds: 5, theatreId });
    const t = await ana.api.createTheatre({ name: `Screening ${stamp}`, kind: 'arts', about: '', city: '', visibility: 'members', needsInvite: false });
    const [open_, inside] = [await film(ana), await film(ana, t)], ids = async (who: KalaApi) => (await who.videos()).map((v) => v.id);
    expect(await open((await visitor.videos()).find((v) => v.id === open_)!.mediaUrl)).toBe(200);
    expect(await ids(ana.api)).toEqual(expect.arrayContaining([open_, inside]));
    for (const who of [visitor, ben.api]) expect(await ids(who)).not.toContain(inside);
    await ana.api.setBlocked(ben.id, true);
    expect(await ids(ben.api)).not.toContain(open_);
    await ana.api.setBlocked(ben.id, false);
  });

  it('counts launch numbers without showing anyone’s days', async () => {
    const before = await mod.api.launchNumbers(), flo = await join('flo'), day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    await flo.api.recordArrival('theatre'); await flo.api.recordArrival('direct'); // Only the first answer counts.
    await flo.api.recordVisit(); await flo.api.recordVisit(); await mod.api.recordVisit();
    for (const who of [flo.api, visitor]) expect(await code(who.launchNumbers())).toBe('not_allowed');
    expect(await code(visitor.recordVisit())).toBe('not_allowed');
    for (const t of ['visits', 'arrivals']) for (const db of [flo.db, mod.db, visitorDb]) {
      expect((await db.from(t).select()).error, t).toBeTruthy();
      expect((await db.from(t).insert({ user_id: flo.id })).error, t).toBeTruthy();
    }
    const joined = await mod.api.launchNumbers();
    expect(joined.creators.joined).toBe(before.creators.joined + 1);
    expect(joined.shared).toEqual({ n: before.shared.n + 1, of: before.shared.of + 1 });
    expect(joined.weeks).toHaveLength(8);
    expect(new Date(joined.weeks[0]!.start).getUTCDay()).toBe(5);
    expect(joined.weeks[0]!.active).toBe(before.weeks[0]!.active + 1); // The moderator's visit isn't counted.
    expect(joined.creators.back7).toEqual(before.creators.back7); // Too soon to say.
    // Pretend they joined 10 days ago: a visit today is outside the first week, so they didn't come back in time.
    await root.from('profiles').update({ terms_accepted_at: day(10) }).eq('id', flo.id);
    expect((await mod.api.launchNumbers()).creators.back7).toEqual({ n: before.creators.back7.n, of: before.creators.back7.of + 1 });
    await root.from('profiles').update({ terms_accepted_at: day(40) }).eq('id', flo.id);
    expect((await mod.api.launchNumbers()).creators.back30).toEqual({ n: before.creators.back30.n + 1, of: before.creators.back30.of + 1 });
    expect(JSON.parse(await flo.api.exportData())).toMatchObject({ arrivedFrom: 'theatre', daysVisited: [expect.any(String)] });
    await flo.api.recordArrival('work'); // Joined too long ago to say.
    await flo.api.deleteAccount();
    expect((await mod.api.launchNumbers()).creators.joined).toBe(before.creators.joined);
  });

  it('keeps clubs inside their theatre, and the star in the directors’ hands', async () => {
    const [jo, kim, lee] = await Promise.all([join('jo'), join('kim'), join('lee')]);
    const f = (name: string, more: object = {}) => ({ name: `${name} ${stamp}`, kind: 'group' as const, about: '', city: '', visibility: 'public' as const, needsInvite: false, ...more });
    const home = await jo.api.createTheatre(f('Campus')), other = await jo.api.createTheatre(f('Other campus'));
    expect(await code(kim.api.createTheatre(f('Dance'), home))).toBe('not_allowed'); // Not a member.
    await kim.api.joinTheatre(home);
    const club = await kim.api.createTheatre(f('Dance'), home);
    expect(await code(jo.api.createTheatre(f('Dance'), other))).toBe('ok'); // Two campuses can each have one.
    expect(await code(jo.api.createTheatre(f('dance'), home))).toBe('invalid');
    expect(await code(kim.api.createTheatre(f('Tango'), club))).toBe('not_allowed');
    expect((await kim.db.from('theatres').update({ part_of: other } as never).eq('id', club)).error).toBeTruthy();
    expect((await kim.db.from('theatres').update({ star_work_id: null } as never).eq('id', club)).error).toBeTruthy();
    expect((await visitor.theatre(home)).clubs.map((c) => [c.id, c.partOf!.joined])).toEqual([[club, false]]);
    await lee.api.joinTheatre(club);
    expect((await lee.api.theatre(home)).role).toBe('member');

    const photo = (p: Person, theatreId: string) => p.api.createWork({ title: 'Leap', description: '', discipline: 'Dance', tags: [], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10, theatreId });
    const here = await photo(lee, home), inClub = await photo(kim, club);
    expect(await code(lee.api.setStar(home, { kind: 'work', id: here }))).toBe('not_allowed');
    expect(await code(jo.api.setStar(home, { kind: 'work', id: inClub }))).toBe('not_available');
    await jo.api.setStar(home, { kind: 'work', id: here });
    expect((await lee.api.notifications()).some((n) => n.kind === 'picked')).toBe(true);
    await lee.api.setLiked(here, true);
    expect((await visitor.theatre(home)).loved).toEqual([]); // Their own doesn't count.
    await kim.api.setLiked(here, true);
    expect(await visitor.theatre(home)).toMatchObject({ star: { kind: 'work', id: here }, loved: [{ id: here }] });
    await lee.api.deleteWork(here);
    expect((await visitor.theatre(home)).star).toBeNull();

    // Closing the theatre closes its clubs, and what's in them.
    await jo.api.updateTheatre(home, f('Campus', { visibility: 'members' }));
    expect(await code(visitor.theatre(club))).toBe('not_available');
    expect(await code(visitor.work(inClub))).toBe('not_available');
    expect((await visitor.theatre(home)).clubs).toEqual([]);
    await kim.api.updateTheatre(club, f('Dance'));
    expect((await kim.api.theatre(club)).visibility).toBe('members');
    expect((await kim.api.theatre(await kim.api.createTheatre(f('Film'), home))).visibility).toBe('members');

    // Kim ran the club alone, so whoever removes them takes over.
    await jo.api.setTheatreRole(home, kim.id, 'removed');
    expect((await jo.api.theatre(club)).role).toBe('director');
    expect(await code(kim.api.theatre(club))).toBe('not_available');
    expect(await code(kim.api.joinTheatre(club))).toBe('not_allowed');
    expect(await code(lee.api.releaseClub(club))).toBe('not_allowed');
    const taken = await lee.api.createTheatre(f('Dance'));
    await jo.api.deleteTheatre(home);
    expect(await jo.api.theatre(club)).toMatchObject({ name: `Dance ${stamp} (2)`, partOf: null, visibility: 'members' });
    expect((await visitor.theatre(taken)).name).toBe(`Dance ${stamp}`);
  });

  it('counts one secret vote each, and shows the audience’s choice once voting has closed', async () => {
    const [max, nia, oz] = await Promise.all([join('max'), join('nia'), join('oz')]);
    const at = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();
    const f = { title: `Vote ${stamp}`, brief: '', disciplines: [], openToAll: false, minutes: 10, needs: 'A phone camera is enough', startsAt: at(-200), endsAt: at(5) };
    const c = await mod.api.createChallenge(f);
    const enter = (p: Person, title: string) => p.api.createWork({ title, description: '', discipline: 'Photography', tags: [], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10, challengeId: c });
    const a = await enter(max, 'A'), b = await enter(nia, 'B');
    expect(await code(visitor.castVote(c, a))).not.toBe('ok');
    expect(await code(max.api.castVote(c, a))).toBe('not_allowed'); // Their own.
    await max.api.castVote(c, b); await oz.api.castVote(c, b); await oz.api.castVote(c, a); await oz.api.castVote(c, b);
    expect(await nia.api.challenge(c)).toMatchObject({ voting: true, voterCount: 2, myVote: null, audience: [], minutes: 10, needs: f.needs });
    expect((await oz.api.challenge(c)).myVote).toBe(b);
    expect((await nia.db.from('votes').select()).data).toEqual([]);
    expect((await oz.db.from('votes').select()).data).toHaveLength(1);
    expect((await oz.db.from('votes').insert({ challenge_id: c, voter_id: nia.id, work_id: a } as never)).error).toBeTruthy();
    expect((await nia.db.rpc('audience_choice' as never, { challenge: c } as never)).error).toBeTruthy();
    expect(JSON.parse(await oz.api.exportData())).toMatchObject({ votes: [{ challenge: f.title, work: 'B' }], daysVisited: expect.any(Array) });

    expect(await code(nia.api.setExample(c, b))).toBe('not_allowed');
    await mod.api.setExample(c, b);
    expect((await visitor.challenge(c)).example!.id).toBe(b);
    expect(await code(nia.api.featureChallenge(c, true))).toBe('not_allowed');
    expect((await mod.db.from('challenges').update({ featured: true } as never).eq('id', c)).error).toBeTruthy();
    const other = await mod.api.createChallenge({ ...f, title: `Other ${stamp}` });
    await mod.api.featureChallenge(other, true); await mod.api.featureChallenge(c, true);
    expect((await visitor.challenges()).filter((x) => x.featured).map((x) => x.id)).toEqual([c]);
    await mod.api.deleteChallenge(other);

    await mod.api.updateChallenge(c, { ...f, endsAt: at(-1) }); // Over, but still voting.
    expect(await visitor.challenge(c)).toMatchObject({ state: 'ended', voting: true, audience: [] });
    expect((await visitor.winners()).map((w) => w.work.id)).not.toContain(b);
    await mod.api.updateChallenge(c, { ...f, endsAt: at(-49) });
    expect(await code(nia.api.castVote(c, a))).toBe('not_allowed');
    expect((await visitor.challenge(c)).audience).toEqual([{ workId: b, votes: 2 }]);
    await mod.api.setPicked(a, true);
    expect((await visitor.winners()).filter((w) => w.challenge.id === c).map((w) => [w.work.id, w.picked, w.votes])).toEqual([[b, false, 2], [a, true, null]]);
    expect((await visitor.profile(nia.name)).wins.map((w) => [w.work.id, w.votes])).toEqual([[b, 2]]);
    await max.api.setBlocked(nia.id, true);
    expect((await max.api.winners()).map((w) => w.work.id)).not.toContain(b);
    await mod.api.deleteChallenge(c);

    // A theatre's own challenge is voted on by its members.
    const t = await max.api.createTheatre({ name: `Jury ${stamp}`, kind: 'group', about: '', city: '', visibility: 'public', needsInvite: false }), own = await max.api.createChallenge(f, t);
    const entry = await max.api.createWork({ title: 'E', description: '', discipline: 'Music', tags: [], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10, challengeId: own });
    expect(await code(oz.api.castVote(own, entry))).toBe('not_allowed');
    await oz.api.joinTheatre(t);
    expect(await code(oz.api.castVote(own, entry))).toBe('ok');
    await max.api.updateTheatre(t, { name: `Jury ${stamp}`, kind: 'group', about: '', city: '', visibility: 'members', needsInvite: false });
    expect(await code(mod.api.featureChallenge(own, true))).toBe('not_allowed');
  });

  it('shows a profile’s roles, spotlight and badges, and its theatres only when asked to', async () => {
    const [pia, quin, rex] = await Promise.all([join('pia', { role: 'enthusiast' }), join('quin'), join('rex')]);
    const photo = (p: Person, title: string, more: object = {}) => p.api.createWork({ title, description: '', discipline: 'Photography', tags: [], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10, ...more });
    const page = (who: { profile: Person['api']['profile'] }, p: Person) => who.profile(p.name);
    expect((await page(visitor, pia)).stageRoles).toEqual(['audience']);
    expect((await page(visitor, quin)).stageRoles).toEqual(['performer']);
    await pia.api.updateProfile({ stageRoles: ['audience', 'performer'] });
    expect((await page(quin.api, pia)).stageRoles).toEqual(['audience', 'performer']);
    expect(await code(pia.api.updateProfile({ stageRoles: [] }))).toBe('invalid');
    expect((await pia.db.from('profiles').update({ stage_roles: ['director'] } as never).eq('id', pia.id)).error).toBeTruthy();

    const club = { kind: 'group' as const, about: '', city: '', needsInvite: false }, open_ = await quin.api.createTheatre({ ...club, name: `Shown ${stamp}`, visibility: 'public' }), closed = await quin.api.createTheatre({ ...club, name: `Unshown ${stamp}`, visibility: 'members' });
    expect((await page(pia.api, quin)).theatres).toEqual([]);
    expect((await page(quin.api, quin)).theatres).toHaveLength(2);
    await quin.api.updateProfile({ showTheatres: true });
    expect((await page(pia.api, quin)).theatres).toEqual([{ id: open_, name: `Shown ${stamp}`, role: 'director' }]); // The other is only for its members.

    const ids = []; for (const t of ['One', 'Two', 'Three', 'Four']) ids.push(await photo(quin, t));
    const inside = await photo(quin, 'Inside', { theatreId: closed });
    expect(await code(pia.api.setPinned(inside, true))).toBe('not_available');
    for (const id of ids.slice(0, 3)) await pia.api.setPinned(id, true);
    expect(await code(pia.api.setPinned(ids[3]!, true))).toBe('not_allowed');
    await pia.api.setPinned(ids[0]!, false); await pia.api.setPinned(ids[3]!, true);
    expect((await page(rex.api, pia)).spotlight.map((w) => w.id)).toEqual([ids[1], ids[2], ids[3]]);
    expect((await pia.api.mySpotlight()).sort()).toEqual([ids[1], ids[2], ids[3]].sort());
    expect((await pia.db.from('spotlight').insert({ user_id: rex.id, work_id: ids[0] } as never)).error).toBeTruthy();
    expect(JSON.parse(await pia.api.exportData())).toMatchObject({ spotlight: ['Two', 'Three', 'Four'], votes: [] });
    await quin.api.setPinned(inside, true);
    expect((await page(quin.api, quin)).spotlight).toHaveLength(1);
    expect((await page(rex.api, quin)).spotlight).toEqual([]);

    expect((await page(visitor, pia)).badges).toEqual([]);
    expect((await page(visitor, quin)).badges).toEqual(['debut']);
    for (let i = 0; i < 6; i++) ids.push(await photo(quin, `More ${i}`));
    for (const id of ids) await pia.api.setLiked(id, true);
    const c = await pia.api.createCollection({ title: 'Best', description: '', isPublic: true });
    for (const id of ids.slice(0, 5)) await pia.api.setInCollection(c, id, true);
    await mod.api.setFounding(pia.id, true);
    expect((await page(visitor, pia)).badges).toEqual(['founding', 'front_row', 'curator']);
    await photo(rex, 'Reply', { interpretsId: ids[0] });
    expect((await page(visitor, rex)).badges).toEqual(['interpreter', 'debut']);

    await quin.api.setBlocked(rex.id, true);
    expect(await code(page(rex.api, quin))).toBe('not_available');
    expect((await page(rex.api, pia)).spotlight).toEqual([]); // Quin's works are gone for them everywhere.
    expect((await rex.api.discoverArtists({ q: pia.name }))[0]!.reasons.join()).toContain('Founding member');
  });

  it('keeps news and activity to the people they’re for', async () => {
    const hana = await join('hana');
    const make = async (who: Person, name: string, more: object = {}) => who.api.createTheatre({ name: `${name} ${stamp}`, kind: 'group', about: '', city: 'Warangal', visibility: 'members', needsInvite: true, ...more });
    const closed = await make(hana, 'Closed club'), open_ = await make(hana, 'Open club', { visibility: 'public', needsInvite: false });
    const post = (body: string) => ({ kind: 'update' as const, body, link: '' });
    await hana.api.postUpdate(post('Rehearsal at five'), closed); await hana.api.postUpdate(post('Open evening'), open_);
    for (const who of [ben.api, visitor]) { expect(await code(who.postUpdate(post('Hello'), open_))).toBe('not_allowed'); expect(await code(who.postUpdate(post('Hello')))).toBe('not_allowed'); }
    expect(await ben.api.updates(closed)).toEqual([]);
    expect((await ben.db.from('updates').select().eq('theatre_id', closed)).data).toEqual([]);
    expect((await visitor.updates(open_)).map((u) => [u.body, u.canDelete])).toEqual([['Open evening', false]]);
    expect((await hana.api.updates(closed))[0]).toMatchObject({ body: 'Rehearsal at five', canDelete: true, author: { id: hana.id } });
    // KALA's own news and links to stories elsewhere come from moderators only.
    const story = { kind: 'news' as const, body: `A story ${stamp}`, link: 'https://example.com/a' };
    expect(await code(hana.api.postUpdate(story))).toBe('not_allowed');
    expect((await hana.db.from('updates').insert({ ...story, theatre_id: open_ })).error).toBeTruthy();
    expect((await mod.db.from('updates').insert({ ...story, link: 'javascript:alert(1)' })).error).toBeTruthy();
    expect((await hana.db.from('updates').insert({ body: 'As Ben', theatre_id: open_, author_id: ben.id })).error).toBeTruthy();
    await mod.api.postUpdate(story);
    await hana.api.createWork({ title: 'Inside', description: '', discipline: 'Photography', tags: ['clubnight'], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10, theatreId: closed });
    await hana.api.createWork({ title: 'Outside', description: '', discipline: 'Photography', tags: ['clubnight'], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10, theatreId: open_ });
    const ivo = await join('ivo', { city: ' warangal ' }), before = await ivo.api.happenings();
    expect(before.news.map((n) => n.body)).toContain(story.body);
    expect(before.updates.map((u) => u.body)).not.toContain('Open evening');
    expect(before.activity).toEqual([]);
    expect(before.around.flatMap((h) => h.work?.title ?? [])).toEqual(['Outside']);
    expect(before.tags.map((t) => t.tag)).not.toContain('clubnight'); // Only one of the two works is visible to them.
    await ivo.api.joinTheatre(open_);
    const after = await ivo.api.happenings();
    expect(after.updates.map((u) => u.body)).toContain('Open evening');
    expect(after.activity.map((h) => h.kind).sort()).toEqual(['joined', 'work']);
    expect(after.around.some((h) => h.theatre?.id === open_)).toBe(false);
    expect((await hana.api.happenings()).activity.filter((h) => h.kind === 'joined').map((h) => h.person?.id)).toEqual([ivo.id]);
    expect(after.busyTheatres.length).toBeGreaterThan(0);
    await ivo.api.setBlocked(hana.id, true);
    expect((await ivo.api.happenings()).updates.map((u) => u.body)).not.toContain('Open evening');
    expect(await ivo.api.updates(open_)).toEqual([]);
    await ivo.api.setBlocked(hana.id, false);
    const [first] = await ivo.api.updates(open_);
    await ivo.api.deleteUpdate(first!.id); // Not theirs: nothing happens.
    expect(await ivo.api.updates(open_)).toHaveLength(1);
    await hana.api.deleteUpdate(first!.id);
    expect(await ivo.api.updates(open_)).toEqual([]);
    expect(await code(visitor.happenings())).toBe('not_allowed');
  });

  it('opens the artist’s meaning only to people who have said what they saw', async () => {
    const w = await ana.api.createWork({ title: 'Umbrella', description: '', discipline: 'Photography', tags: [], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10, meaning: 'Strangers being careful', wantsFeedback: true });
    await cy.api.shareView(w, 'Someone waiting');
    let seen = await ben.api.work(w);
    expect(seen).toMatchObject({ hasMeaning: true, wantsFeedback: true, answered: false, meaning: null, myView: null, views: [], viewCount: 1, comments: [], commentCount: 0 });
    expect(await visitor.work(w)).toMatchObject({ meaning: null, views: [], viewCount: 1 });
    expect((await ben.db.from('meanings').select()).error).toBeTruthy();
    expect((await ana.db.from('meanings').select()).error).toBeTruthy();
    expect(await code(ben.api.updateWork(w, { title: 'x', description: '', discipline: 'Photography', tags: [], noAiTraining: true, meaning: 'Mine' }))).toBe('not_allowed');
    expect(await code(ana.api.shareView(w, 'My own'))).toBe('not_allowed');
    expect(await code(visitor.shareView(w, 'Hello'))).toBe('not_allowed');
    await ben.api.shareView(w, 'A small kindness');
    expect(await code(ben.api.shareView(w, 'Again'))).toBe('invalid');
    seen = await ben.api.work(w);
    expect(seen).toMatchObject({ meaning: 'Strangers being careful', answered: true, commentCount: 0 });
    expect(seen.myView!.body).toBe('A small kindness');
    expect(seen.views.map((v) => v.body)).toEqual(['Someone waiting']);
    const mine = await ana.api.work(w);
    expect(mine.views).toHaveLength(2);
    await ana.api.addComment(w, 'You saw it', mine.views.find((v) => v.author.id === ben.id)!.id);
    expect((await ben.api.work(w)).myView!.replies.map((r) => r.body)).toEqual(['You saw it']);
    expect((await ben.api.work(w)).commentCount).toBe(0);
    await ben.api.report('comment', seen.views[0]!.id, { reason: 'spam', note: '' });
    await ben.api.deleteComment(seen.myView!.id);
    expect((await ben.api.work(w)).meaning).toBeNull();
    await ana.api.updateWork(w, { title: 'Umbrella', description: '', discipline: 'Photography', tags: [], noAiTraining: true, meaning: '', wantsFeedback: false });
    expect(await ana.api.work(w)).toMatchObject({ meaning: null, hasMeaning: false, wantsFeedback: false });
  });

  it('opens the meaning after a feeling alone, and tells only the artist who felt it', async () => {
    const w = await share(ana, 'One tap');
    await ana.api.updateWork(w, { title: 'One tap', description: '', discipline: 'Photography', tags: [], noAiTraining: true, meaning: 'Waiting', wantsFeedback: false });
    await ben.api.setLiked(w, true);
    expect(await ben.api.work(w)).toMatchObject({ answered: false, meaning: null });
    await ben.api.setFeeling(w, 'calm'); await cy.api.setFeeling(w, 'moved'); await cy.api.shareView(w, 'A door');
    const seen = await ben.api.work(w);
    expect(seen).toMatchObject({ answered: true, meaning: 'Waiting', myView: null, felt: [], feeling: 'calm' });
    expect(seen.views).toMatchObject([{ body: 'A door', feeling: null }]);
    expect(seen.feelings).toHaveLength(2);
    const mine = await ana.api.work(w);
    expect(mine.felt).toMatchObject([{ person: { id: ben.id }, feeling: 'calm' }]);
    expect(mine.views).toMatchObject([{ author: { id: cy.id }, feeling: 'moved' }]);
    expect(await visitor.work(w)).toMatchObject({ meaning: null, felt: [], views: [] });
    // Nobody can go round the page and read who felt what.
    expect((await cy.db.from('likes').select('user_id, feeling').eq('work_id', w)).error).toBeTruthy();
    expect((await visitorDb.from('likes').select('feeling')).error).toBeTruthy();
    expect((await cy.db.from('likes').select('user_id').eq('work_id', w)).data).toEqual([{ user_id: cy.id }]);
    await ben.api.setFeeling(w, null);
    expect((await ben.api.work(w)).meaning).toBeNull();
  });

  it('counts a feeling as one like, and suggests people with a hello', async () => {
    const w = await share(ana, 'Felt');
    await ben.api.setFeeling(w, 'calm'); await ben.api.setFeeling(w, 'moved'); await cy.api.setLiked(w, true);
    expect(await ben.api.work(w)).toMatchObject({ likeCount: 2, liked: true, feeling: 'moved', feelings: [{ feeling: 'moved', count: 1 }] });
    const told = (await ana.api.notifications()).filter((n) => n.kind === 'like' && n.work?.id === w);
    expect(told.flatMap((n) => n.actors)).toHaveLength(2);
    expect(await code(visitor.setFeeling(w, 'calm'))).toBe('not_allowed');
    expect((await ben.db.rpc('set_feeling', { work: w, how: 'rude' })).error).toBeTruthy();
    expect(JSON.parse(await ben.api.exportData()).feelings.at(-1)).toMatchObject({ work: 'Felt', feeling: 'moved' });
    await ben.api.setFeeling(w, null);
    expect(await ben.api.work(w)).toMatchObject({ likeCount: 1, liked: false, feeling: null });
    const zed = await join('zed'), three = await zed.api.suggestions();
    expect(three.length).toBeGreaterThan(0);
    expect(three.length).toBeLessThanOrEqual(3);
    const s = three.find((x) => x.kind === 'person')!;
    if (s.kind === 'person') { await zed.api.requestConnection(s.person.id, { reason: s.reason, note: s.hello }); expect((await zed.api.connections()).outgoing).toHaveLength(1); }
  });

  it('carries a university from one photograph to a showcase', async () => {
    const [kav, ravi, laks, out] = await Promise.all([join('kav'), join('ravi'), join('laks'), join('out')]);
    const home = { kind: 'university' as const, about: '', city: '', needsInvite: false };
    const uni = await kav.api.createTheatre({ ...home, name: `Musi ${stamp}`, visibility: 'public' });
    await ravi.api.joinTheatre(uni); await laks.api.joinTheatre(uni);
    const make = (p: Person, title: string, more: Partial<NewWork> = {}) => p.api.createWork({ title, description: '', discipline: 'Photography', tags: [], noAiTraining: true, ownershipConfirmed: true, file: jpg, thumb: jpg, width: 10, height: 10, theatreId: uni, ...more });

    // Photo, poem, then a song made by two people.
    const photo = await make(kav, 'Lane'), poem = await make(ravi, 'Lines', { interpretsId: photo, discipline: 'Literature and poetry', file: null, thumb: null, body: 'Rain, twice.' });
    expect(await code(ravi.api.askMaker(poem, laks.id))).toBe('not_allowed'); // Not connected yet.
    await ravi.api.requestConnection(laks.id, ask);
    await laks.api.respondConnection((await laks.api.connections()).incoming[0]!.id, true);
    const song = await make(ravi, 'Song', { interpretsId: photo, withIds: [laks.id] });
    expect(await ravi.api.work(song)).toMatchObject({ makers: [], asked: [{ id: laks.id }] });
    expect(await laks.api.work(song)).toMatchObject({ askedToMake: true, asked: [], isMaker: false });
    expect((await visitor.work(song)).makers).toEqual([]);
    expect((await laks.api.notifications())[0]).toMatchObject({ kind: 'maker_request', work: { id: song } });
    expect((await out.db.from('work_makers').select()).data ?? []).toEqual([]);
    expect(await code(out.api.answerMaker(song, true))).toBe('not_available');
    await laks.api.answerMaker(song, true);
    expect((await visitor.work(song)).makers.map((p) => p.id)).toEqual([laks.id]);
    expect((await laks.api.profile(laks.name)).works.map((w) => w.id)).toContain(song);
    expect((await ravi.api.notifications()).some((n) => n.kind === 'maker_accepted')).toBe(true);
    expect((await laks.api.work(song)).isMaker).toBe(true);
    expect(await code(laks.api.shareView(song, 'Mine too'))).toBe('not_allowed');
    expect((await laks.db.from('works').update({ title: 'Mine' }).eq('id', song).select()).data).toEqual([]);

    // The theatre curates together.
    const c = await ravi.api.createCollection({ title: 'One rain', description: '', isPublic: false, theatreId: uni }, photo);
    await laks.api.setInCollection(c, song, true); await kav.api.setInCollection(c, poem, true);
    expect(await code(out.api.createCollection({ title: 'No', description: '', isPublic: true, theatreId: uni }))).not.toBe('ok');
    await out.api.setInCollection(c, photo, true).catch(() => {});
    const seen = await visitor.collection(c);
    expect(seen).toMatchObject({ isPublic: true, theatre: { id: uni }, canAdd: false, canManage: false, count: 3 });
    expect(seen.addedBy[song]).toMatchObject({ id: laks.id });
    await laks.api.setInCollection(c, photo, false).catch(() => {});
    expect((await visitor.collection(c)).works).toHaveLength(3); // Members take out only what they added.
    expect(await laks.api.collection(c)).toMatchObject({ canAdd: true, canManage: false });
    expect((await laks.api.myCollections()).map((x) => x.id)).toContain(c);

    // A director turns it into a showcase.
    const day = 86_400_000, soon = new Date(Date.now() + day).toISOString(), now = new Date(Date.now() - 1000).toISOString();
    const show = { title: 'One rain, many hands', statement: 'Walk in.', opensAt: soon, closesAt: null, rooms: [photo, poem, song].map((workId) => ({ workId, label: 'Look' })) };
    expect(await code(laks.api.saveShowcase(uni, show))).toBe('not_allowed');
    expect(await code(out.api.saveShowcase(uni, show))).toBe('not_allowed');
    const id = await kav.api.saveShowcase(uni, show);
    expect(await code(visitor.showcase(id))).toBe('not_available');
    expect((await visitor.work(photo)).showcases).toEqual([]);
    expect((await kav.api.theatre(uni)).showcases).toHaveLength(1);
    await kav.api.saveShowcase(uni, { ...show, opensAt: now }, id);
    const walk = await visitor.showcase(id);
    expect(walk).toMatchObject({ state: 'open', count: 3, canManage: false });
    expect(walk.rooms.map((r) => r.work.id)).toEqual([photo, poem, song]);
    expect(walk.rooms[1]!.work.body).toBe('Rain, twice.');
    expect(await open(walk.rooms[0]!.mediaUrl!)).toBe(200);
    expect((await visitor.showcases()).map((s) => s.id)).toContain(id);
    expect((await visitor.work(song)).showcases).toEqual([{ id, title: show.title }]);
    expect((await laks.api.notifications()).filter((n) => n.kind === 'showcase')).toHaveLength(1);
    expect((await visitorDb.from('showcases').delete().eq('id', id)).error).toBeTruthy();
    await out.api.deleteShowcase(id).catch(() => {}); await out.api.leaveShowcase(id, song).catch(() => {});
    expect((await visitor.showcase(id)).count).toBe(3);
    await ravi.api.leaveShowcase(id, poem);
    expect((await visitor.showcase(id)).rooms.map((r) => r.work.id)).toEqual([photo, song]);

    // Closing the theatre's doors closes its collection and its showcase too.
    await kav.api.updateTheatre(uni, { ...home, name: `Musi ${stamp}`, visibility: 'members' });
    expect(await code(visitor.collection(c))).toBe('not_available');
    expect(await code(visitor.showcase(id))).toBe('not_available');
    expect((await laks.api.showcase(id)).count).toBe(2);
    await laks.api.removeMaker(song, laks.id);
    expect((await ravi.api.work(song)).makers).toEqual([]);
    await ravi.api.deleteAccount(); // The collection outlives whoever started it.
    expect((await kav.api.collection(c)).title).toBe('One rain');
  }, 30000);

  it('takes a work’s mood from what people felt, and never shows who felt it', async () => {
    const w = await share(ana, `Mood ${stamp}`), q = `mood ${stamp}`, found = async (mood?: 'new' | 'calm' | 'smile') => (await cy.api.discoverWorks({ q, mood })).map((x) => x.id);
    expect((await visitor.work(w)).mood).toBeNull();
    expect(await found('new')).toEqual([w]);
    await ben.api.setLiked(w, true);
    expect((await visitor.work(w)).mood).toBeNull(); // A plain like has no mood.
    await ben.api.setFeeling(w, 'calm');
    expect(await found('calm')).toEqual([w]); expect(await found('new')).toEqual([]); expect(await found()).toEqual([w]);
    await cy.api.setFeeling(w, 'smile'); // Level, so the newer one.
    expect(await found('smile')).toEqual([w]);
    await mod.api.setFeeling(w, 'calm');
    expect(await visitor.work(w)).toMatchObject({ mood: 'calm', likeCount: 3 });
    // One person's feeling can't be worked out from a list of who responded.
    expect((await cy.db.from('likes').select('user_id').eq('work_id', w)).data).toEqual([{ user_id: cy.id }]);
    expect((await visitorDb.from('likes').select('user_id')).data).toEqual([]);
    expect((await ana.db.from('likes').select('user_id').eq('work_id', w)).data).toEqual([]);
    await cy.api.setLiked(w, false);
    expect((await ana.api.work(w)).likeCount).toBe(2);
    // The app that's already installed asks without a mood.
    expect((await cy.db.rpc('discover_works', { q, in_discipline: '', in_city: '', most: 5 })).data).toHaveLength(1);
    expect(await code(visitor.discoverWorks({}))).toBe('not_allowed');
  }, 30000);

  it('keeps a theatre’s places in its members’ hands', async () => {
    const [boss, artist, out] = await Promise.all([join('pboss'), join('partist'), join('pout')]);
    const home = { name: `Places ${stamp}`, about: '', kind: 'university' as const, city: '', visibility: 'public' as const, needsInvite: false };
    const uni = await boss.api.createTheatre(home), other = await out.api.createTheatre({ ...home, name: `Elsewhere ${stamp}` });
    await artist.api.joinTheatre(uni);
    const club = await artist.api.createTheatre({ ...home, name: `Club ${stamp}` }, uni);
    expect(await code(out.api.savePlace(uni, { name: 'Gate' }))).toBe('not_allowed');
    expect(await code(visitor.savePlace(uni, { name: 'Gate' }))).not.toBe('ok');
    const gate = await artist.api.savePlace(uni, { name: ' Main gate ' });
    expect(await artist.api.savePlace(club, { name: 'main GATE' })).toBe(gate); // The same place, from its club too.
    expect((await visitor.places(club)).map((p) => p.id)).toEqual([gate]);
    expect(await code(artist.api.savePlace(uni, { name: 'Gate', x: 0.4, y: 0.6 }, gate))).toBe('not_allowed');
    await boss.api.savePlace(uni, { name: 'Gate', x: 0.4, y: 0.6 }, gate);
    expect((await artist.db.from('places').insert({ theatre_id: uni, name: 'Side door' })).error).toBeTruthy();
    expect((await artist.db.from('places').delete().eq('id', gate)).error).toBeTruthy();

    const fields = { title: 'Placed', description: '', discipline: 'Photography' as const, tags: [], noAiTraining: true, ownershipConfirmed: true as const, file: jpg, thumb: jpg, width: 10, height: 10 };
    const inUni = await artist.api.createWork({ ...fields, theatreId: uni, placeId: gate }), inClub = await artist.api.createWork({ ...fields, theatreId: club, placeId: gate, membersOnly: true });
    expect(await code(artist.api.createWork({ ...fields, placeId: gate }).then(async (id) => { expect((await artist.api.work(id)).place).toBeNull(); }))).toBe('ok');
    expect(await code(out.api.createWork({ ...fields, theatreId: other, placeId: gate }))).toBe('invalid');
    expect((await visitor.work(inUni)).place).toEqual({ id: gate, name: 'Gate' });
    expect(await visitor.place(gate)).toMatchObject({ x: expect.closeTo(0.4), y: expect.closeTo(0.6), count: 1, canManage: false, theatre: { id: uni }, works: [{ id: inUni }] });
    expect((await artist.api.place(gate)).works.map((w) => w.id).sort()).toEqual([inUni, inClub].sort()); // Members-only work is counted only for members.
    expect((await boss.api.places(uni))[0]).toMatchObject({ canManage: true });
    expect(await visitor.places(uni, { discipline: 'Photography' })).toMatchObject([{ count: 1, latest: [{ id: inUni }] }]);
    expect(await visitor.places(uni, { discipline: 'Music' })).toMatchObject([{ id: gate, count: 0, latest: [] }]);
    expect(JSON.parse(await artist.api.exportData()).places).toHaveLength(2);

    const { theatreId: _t, ...edit } = { ...fields, theatreId: uni };
    await artist.api.updateWork(inUni, { ...edit, title: 'Still placed' });
    expect((await visitor.work(inUni)).place?.id).toBe(gate);
    await artist.api.updateWork(inUni, { ...edit, placeId: null });
    expect((await visitor.work(inUni)).place).toBeNull();
    await artist.api.updateWork(inUni, { ...edit, placeId: gate });

    for (let i = 1; i < 30; i++) await artist.api.savePlace(uni, { name: `Spot ${i}` });
    expect(await code(artist.api.savePlace(uni, { name: 'One too many' }))).toBe('not_allowed');
    expect(await code(artist.api.deletePlace(gate))).toBe('not_allowed');
    await boss.api.updateTheatre(uni, { ...home, visibility: 'members' });
    expect(await visitor.places(uni)).toEqual([]);
    expect(await code(visitor.place(gate))).toBe('not_available');
    await boss.api.deletePlace(gate);
    expect((await artist.api.work(inUni)).place).toBeNull();
  }, 30000);

  it('suspends a person: nobody sees them, and they can only read why, reply, take their data and leave', async () => {
    const [sam, pal, second] = await Promise.all([join('sam'), join('pal'), join('second')]);
    await root.from('admins').insert({ user_id: second.id });
    const w = await share(sam, `Suspended ${stamp}`), theirs = await share(pal, `Pal ${stamp}`), url1 = (await visitor.work(w)).mediaUrl!;
    await pal.api.requestConnection(sam.id, ask);
    await sam.api.addComment(theirs, 'A comment by Sam');
    expect(await code(pal.api.suspend(sam.id, { reason: 'spam', note: 'x', days: 7 }))).toBe('not_allowed');
    expect(await code(mod.api.suspend(second.id, { reason: 'spam', note: 'x', days: 7 }))).toBe('not_allowed');
    await pal.api.report('profile', sam.id, { reason: 'spam', note: '' });
    await mod.api.suspend(sam.id, { reason: 'spam', note: 'Forty copies of one message.', days: 7 });
    for (const who of [visitor, pal.api]) {
      expect(await code(who.work(w))).toBe('not_available');
      expect(await code(who.profile(sam.name))).toBe('not_available');
    }
    expect((await pal.api.work(theirs)).comments).toEqual([]);
    expect((await pal.api.discoverWorks({ q: `suspended ${stamp}` }))).toEqual([]);
    expect((await visitorDb.storage.from('works').createSignedUrl(`${sam.id}/${w}.jpg`, 60)).error).toBeTruthy();
    expect(url1).toBeTruthy();
    expect((await mod.api.work(w)).id).toBe(w); // Moderators still can.
    expect((await pal.api.notifications()).some((n) => n.kind === 'report_outcome')).toBe(true);

    expect(await sam.api.session()).toMatchObject({ id: sam.id, suspended: true });
    expect((await sam.api.standing()).suspension).toMatchObject({ reason: 'spam', note: 'Forty copies of one message.' });
    for (const tried of [() => share(sam), () => sam.api.addComment(theirs, 'Again'), () => sam.api.setLiked(theirs, true), () => sam.api.setFeeling(theirs, 'calm'), () => sam.api.report('work', theirs, { reason: 'spam', note: '' }), () => sam.api.createTheatre({ name: `No ${stamp}`, kind: 'arts', about: '', city: '', visibility: 'public', needsInvite: false })]) expect(await code(tried())).not.toBe('ok');
    await sam.db.from('works').update({ title: 'Changed' }).eq('id', w); await sam.db.from('profiles').update({ bio: 'Changed' }).eq('id', sam.id);
    expect((await mod.api.work(w)).title).toBe(`Suspended ${stamp}`); expect((await mod.api.profile(sam.name)).bio).toBe('');
    expect((await sam.db.from('connections').update({ status: 'accepted' }).eq('recipient_id', sam.id)).error).toBeTruthy();
    const { data: request } = await root.from('connections').select('id').eq('recipient_id', sam.id).single();
    expect(await code(sam.api.respondConnection(request!.id, true))).toBe('not_allowed');
    expect(JSON.parse(await sam.api.exportData()).decisions.suspension.reason).toBe('spam');

    // One reply, read by somebody else.
    const d = (await sam.api.standing()).decisions[0]!;
    expect(await code(pal.api.appeal(d.id, 'Not mine'))).toBe('not_available');
    await sam.api.appeal(d.id, 'They were invitations to a show.');
    expect(await code(sam.api.appeal(d.id, 'And another thing'))).toBe('not_allowed');
    const a = (await mod.api.desk()).appeals.find((x) => x.person.id === sam.id)!;
    expect(a).toMatchObject({ statement: 'They were invitations to a show.', mayDecide: false });
    expect(await code(mod.api.decideAppeal(a.id, false, 'No.'))).toBe('not_allowed');
    expect(await code(pal.api.desk())).toBe('not_allowed');
    await second.api.decideAppeal(a.id, true, 'You’re right, sorry.');
    expect((await visitor.work(w)).id).toBe(w);
    expect(await sam.api.session()).toMatchObject({ suspended: false });
    expect((await sam.api.standing())).toMatchObject({ suspension: null, decisions: [{ appeal: { restored: true, answer: 'You’re right, sorry.' } }] });
    expect((await pal.api.work(theirs)).comments).toHaveLength(1);

    // For good takes two moderators.
    await mod.api.suspend(sam.id, { reason: 'harassment', note: 'Threats.', days: null });
    const wait = (await second.api.desk()).toApprove.find((x) => x.person.id === sam.id)!;
    expect(await code(mod.api.approveSuspension(wait.id))).toBe('not_allowed');
    await second.api.approveSuspension(wait.id);
    expect((await sam.api.standing()).suspension).toMatchObject({ until: null });
    expect((await mod.api.findMembers(`sam-${stamp}@example.com`))[0]).toMatchObject({ person: { id: sam.id }, suspension: { until: null } });
    expect(await mod.api.findMembers(`am-${stamp}@example`)).toEqual([]); // Part of an address finds nobody.
    expect(await code(pal.api.findMembers('sam'))).toBe('not_allowed');
    const log = await mod.api.decisionLog();
    expect(log.slice(0, 2).map((x) => x.action)).toEqual(['suspend_for_good', 'suspend']);
    expect((await root.from('moderation_actions').delete().eq('owner_id', sam.id)).error).toBeTruthy(); // Not even KALA's own key can change the record.
    expect((await mod.db.from('suspensions').select()).error).toBeTruthy();
    await sam.api.deleteAccount();
    await root.from('admins').delete().eq('user_id', second.id);
  }, 30000);

  it('hides a work reported for nudity at once, and puts removed comments back exactly as they were', async () => {
    const [art, rep] = await Promise.all([join('art'), join('rep')]);
    const w = await share(art, `Held ${stamp}`);
    await rep.api.report('work', w, { reason: 'sexual', note: '' });
    expect(await code(visitor.work(w))).toBe('not_available');
    const r = (await mod.api.reports()).find((x) => x.targetId === w)!;
    expect(r).toMatchObject({ held: true, severity: 'critical', strikes: 0 });
    expect((await mod.api.notifications()).some((n) => n.text?.startsWith('Urgent: something was reported for nudity'))).toBe(true);
    await mod.api.resolveReport(r.id, 'dismiss');
    expect((await visitor.work(w)).id).toBe(w);
    await rep.api.report('work', w, { reason: 'sexual', note: '' });
    expect((await visitor.work(w)).id).toBe(w); // Already looked at, so it waits for a moderator instead.
    const again = (await mod.api.reports()).find((x) => x.targetId === w)!;
    expect(again.wrongReports).toBe(1); // So moderators can see who sends false ones.
    await mod.api.resolveReport(again.id, 'dismiss');
    expect((await mod.api.findMembers(rep.name))[0]!.wrongReports).toBe(2);

    await rep.api.addComment(w, 'First thought');
    const c = (await art.api.work(w)).comments[0]!;
    await art.api.addComment(w, 'A reply', c.id);
    const before = (await visitor.work(w)).comments;
    await art.api.report('comment', c.id, { reason: 'harassment', note: '' });
    await mod.api.resolveReport((await mod.api.reports()).find((x) => x.targetId === c.id)!.id, 'hide');
    expect((await art.api.work(w)).comments).toEqual([]);
    expect((await art.db.from('removed_content').select()).error).toBeTruthy();
    await rep.api.appeal((await rep.api.standing()).decisions[0]!.id, 'It was kind.');
    const ap = (await mod.api.desk()).appeals.find((x) => x.person.id === rep.id)!;
    expect(ap.mayDecide).toBe(false); // Not even when KALA has no other moderator.
    expect(await code(mod.api.decideAppeal(ap.id, true, 'It was.'))).toBe('not_allowed');
    const other = await join('other'); await root.from('admins').insert({ user_id: other.id });
    const told = (await art.api.notifications()).length;
    await other.api.decideAppeal(ap.id, true, 'It was.');
    await root.from('admins').delete().eq('user_id', other.id);
    expect((await visitor.work(w)).comments).toEqual(before);
    expect((await art.api.notifications())).toHaveLength(told);
  }, 30000);

  it('stops someone from posting while they can still look, and moves urgent reports on when nobody takes them', async () => {
    const [lou, kim, back] = await Promise.all([join('stopped'), join('keen'), join('backup')]);
    await root.from('admins').insert({ user_id: back.id });
    const mine = await share(lou, `Lou ${stamp}`), w = await share(kim, `Kim ${stamp}`);
    expect(await code(mod.api.suspend(lou.id, { reason: 'spam', note: 'x', days: null, scope: 'posting' }))).toBe('invalid');
    await mod.api.suspend(lou.id, { reason: 'spam', note: 'Too many comments.', days: 3, scope: 'posting' });
    expect((await visitor.work(mine)).id).toBe(mine);
    expect(await lou.api.session()).toMatchObject({ suspended: false });
    await lou.api.setFeeling(w, 'calm');
    for (const tried of [() => share(lou), () => lou.api.addComment(w, 'Hi'), () => lou.api.requestConnection(kim.id, ask)]) expect(await code(tried())).toBe('not_allowed');
    expect((await lou.db.from('works').insert({ id: crypto.randomUUID(), owner_id: lou.id, title: 'Straight in' })).error).toBeTruthy();
    expect((await lou.api.standing())).toMatchObject({ suspension: { scope: 'posting' }, decisions: [{ action: 'restrict' }] });
    await lou.api.appeal((await lou.api.standing()).decisions[0]!.id, 'I’ve stopped.');
    await back.api.decideAppeal((await back.api.desk()).appeals.find((x) => x.person.id === lou.id)!.id, true, 'Thank you.');
    await lou.api.addComment(w, 'Hi');

    // Hiding at once can be turned off. Then the work stays up, and somebody has to take the report.
    expect(await code(kim.api.setHideAtOnce(false))).toBe('not_allowed');
    await mod.api.setHideAtOnce(false);
    await lou.api.report('work', w, { reason: 'sexual', note: '' });
    expect((await visitor.work(w)).id).toBe(w);
    await mod.api.setHideAtOnce(true);
    const r = (await mod.api.reports()).find((x) => x.targetId === w)!;
    expect(r).toMatchObject({ held: false, takenBy: null, mine: false });
    const nudges = async () => (await back.api.notifications()).filter((n) => n.text?.startsWith('Urgent: nobody has taken')).length;
    await kim.api.recordVisit(); expect(await nudges()).toBe(0);
    await root.from('reports').update({ created_at: new Date(Date.now() - 21 * 60_000).toISOString() }).eq('id', r.id);
    await kim.api.recordVisit(); expect(await nudges()).toBe(1);
    expect(await code(kim.api.takeReport(r.id))).toBe('not_allowed');
    await back.api.takeReport(r.id);
    expect((await mod.api.reports()).find((x) => x.targetId === w)).toMatchObject({ mine: false });
    expect(await code(mod.api.takeReport(r.id))).toBe('not_available');
    await back.api.resolveReport(r.id, 'dismiss');
    expect((await mod.api.decisionLog()).every((x) => x.rules)).toBe(true);

    // A choice is kept with its words, and the newest one counts.
    expect((await kim.api.session())!.countUse).toBe(false);
    await kim.api.setChoice('usage', true, 'Count me.'); expect((await kim.api.session())!.countUse).toBe(true);
    await kim.api.setChoice('usage', false, 'Count me.'); expect((await kim.api.session())!.countUse).toBe(false);
    expect(JSON.parse(await kim.api.exportData()).choices).toHaveLength(2);
    expect(await code(visitor.setChoice('usage', true, 'x'))).not.toBe('ok');
    expect((await kim.db.from('choices').select()).error).toBeTruthy();
    await root.from('admins').delete().eq('user_id', back.id);
  }, 30000);

  it('says how a work was made, shows links only what is public, and hands Discover out in pages', async () => {
    const [art, fan] = await Promise.all([join('pagemaker'), join('pagefan')]);
    const w = await share(art, `Linked ${stamp}`);
    await art.api.updateWork(w, { title: `Linked ${stamp}`, description: '', discipline: 'Photography', tags: [`p${stamp}`], noAiTraining: true, ai: 'helped' });
    expect((await visitor.work(w)).ai).toBe('helped');
    const look = async (kind: string, target: string) => (await visitorDb.rpc('link_preview', { kind, target })).data as { title: string; picture: string; ai: string } | null;
    const shown = (await look('work', w))!;
    expect(shown).toMatchObject({ title: `Linked ${stamp}`, ai: 'helped' });
    const at = `${process.env.SUPABASE_TEST_URL}/storage/v1/object/works/${shown.picture}`, headers = { apikey: process.env.SUPABASE_TEST_KEY! };
    if (shown.picture) expect((await fetch(at, { headers })).ok).toBe(true);

    for (let i = 0; i < 3; i++) await art.api.updateWork(await share(art, `Page ${i} ${stamp}`), { title: `Page ${i} ${stamp}`, description: '', discipline: 'Photography', tags: [`p${stamp}`], noAiTraining: true });
    const rows = async (skip: number, most: number) => ((await fan.db.rpc('discover_works', { q: `#p${stamp}`, most, skip })).data as { id: string }[]).map((x) => x.id);
    const all = await rows(0, 10);
    expect(all).toHaveLength(4);
    expect([...await rows(0, 2), ...await rows(2, 2)]).toEqual(all);
    expect(await fan.api.discoverWorks({ q: `#p${stamp}`, page: 1 })).toEqual([]);
    await fan.api.setBlocked(art.id, true);
    expect(await rows(2, 2)).toEqual([]); // Later pages keep to the same rules.
    await fan.api.setBlocked(art.id, false);

    await root.from('works').update({ hidden: true }).eq('id', w);
    expect(await look('work', w)).toBeNull();
    if (shown.picture) expect((await fetch(at, { headers })).ok).toBe(false);
    const t = await art.api.createTheatre({ name: `Quiet ${stamp}`, kind: 'arts', about: '', city: '', visibility: 'members', needsInvite: false });
    expect(await look('theatre', typeof t === 'string' ? t : (t as { id: string }).id)).toBeNull();
  }, 30000);

  it('takes complaints from people without an account, and counts use without names', async () => {
    const f = { kind: 'copyright' as const, name: 'Lata', email: `lata-${stamp}@example.com`, link: '', details: 'That is my photograph.' };
    const n = await visitor.fileComplaint(f);
    expect(await visitor.complaintStatus(n, f.email.toUpperCase())).toMatchObject({ number: n, answeredAt: null });
    expect(await code(visitor.complaintStatus(n, 'someone@example.com'))).toBe('not_available');
    expect((await visitorDb.from('complaints').select()).error).toBeTruthy();
    const c = (await mod.api.desk()).complaints.find((x) => x.number === n)!;
    await mod.api.answerComplaint(c.id, 'We took it down.');
    expect(await visitor.complaintStatus(n, f.email)).toMatchObject({ answer: 'We took it down.' });
    for (let i = 0; i < 4; i++) await visitor.fileComplaint(f);
    expect(await code(visitor.fileComplaint(f))).toBe('rate_limited');
    await visitor.recordUse({ feeling: 3, 'Not an event': 2, like: 1 }); await ben.api.recordUse({ feeling: 2 });
    await visitor.recordError('It broke', '/w/:id', 'test'); await visitor.recordError('It broke', '/w/:id', 'test');
    const used = await mod.api.useNumbers();
    expect(used.events.find((e) => e.event === 'feeling')!.week).toBeGreaterThanOrEqual(5);
    expect(used.events.some((e) => e.event.startsWith('Not'))).toBe(false);
    expect(used.errors.find((e) => e.message === 'It broke')!.n).toBeGreaterThanOrEqual(2);
    expect(await code(ben.api.useNumbers())).toBe('not_allowed');
  }, 30000);

  it('lets people join as artist, viewer or both, without interests', async () => {
    const both = await join('both', { onboard: false }), f = { displayName: 'Both', bio: '', city: '', showCity: true, disciplines: ['Music' as const], interests: [], adult: true as const, terms: true as const };
    const p = await both.api.completeOnboarding({ ...f, username: `both_${stamp}`, stageRoles: ['performer', 'audience'] });
    expect(p).toMatchObject({ stageRoles: ['performer', 'audience'], role: 'artist', interests: [] });
    const look = await join('look', { onboard: false });
    expect(await look.api.completeOnboarding({ ...f, username: `look_${stamp}`, stageRoles: ['audience'] })).toMatchObject({ stageRoles: ['audience'], role: 'enthusiast' });
    expect((await look.api.home()).artists).toBeDefined();
    expect(await look.api.googleReady()).toBe(false);
  }, 30000);

  it('deletes an account with its files', async () => {
    const eve = await join('eve'), w = await share(eve, 'Gone soon');
    await eve.api.setAvatar(jpg);
    expect(JSON.parse(await eve.api.exportData()).works).toHaveLength(1);
    await eve.api.deleteAccount();
    expect(await code(visitor.work(w))).toBe('not_available');
    expect((await root.storage.from('works').list(eve.id)).data).toEqual([]);
    expect((await root.storage.from('avatars').list(eve.id)).data).toEqual([]);
    expect((await root.auth.admin.getUserById(eve.id)).data.user).toBeNull();
  });

  it('works out first steps from what members did, and nothing else', async () => {
    const [dee, eli] = await Promise.all([join('dee'), join('eli')]);
    const start = await dee.api.guide();
    expect(start.done).toEqual([]);
    const id = await share(eli);
    expect((await eli.api.guide()).done).toEqual(['share']);
    expect((await eli.api.guide()).at).toMatchObject({ mean: id, reply: undefined });
    expect((await dee.api.guide()).at).toMatchObject({ feel: id, say: id, meet: eli.name });
    await dee.api.setFeeling(id, 'calm');
    expect((await dee.api.guide()).done).toEqual(['feel']);
    await dee.api.shareView(id, 'Rain on a tin roof');
    await dee.api.requestConnection(eli.id, ask);
    expect((await dee.api.guide()).done).toEqual(['feel', 'say', 'meet']);
    const heard = await eli.api.guide();
    expect([heard.done, heard.at.reply]).toEqual([['share'], id]);
    await eli.api.addComment(id, 'Thank you', (await eli.api.work(id)).views[0]!.id);
    await eli.api.createTheatre({ name: `Eli ${stamp}`, kind: 'group', about: '', city: '', visibility: 'public', needsInvite: false });
    expect((await eli.api.guide()).done).toEqual(['share', 'theatre', 'reply']);
    expect(await code(visitor.guide())).toBe('signed_out');
  });
});
