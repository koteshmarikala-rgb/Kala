/** Runs against a local Supabase: `npx supabase start`, then `pnpm test:database`. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { KalaError } from '@kala/types';
import type { KalaApi } from '../contract';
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

  async function join(name: string, more: { city?: string; showCity?: boolean; onboard?: boolean } = {}): Promise<Person> {
    const email = `${name}-${stamp}@example.com`, password = `pw-${stamp}-${name}`, username = `${name}_${stamp}`;
    const { data, error } = await root.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const db = createClient(url, key, separate);
    await db.auth.signInWithPassword({ email, password });
    const api = createSupabaseApi(url, key, { siteUrl: 'http://localhost:5173', client: db });
    if (more.onboard !== false) await api.completeOnboarding({
      role: 'artist', displayName: name, username, bio: '', city: more.city ?? 'Hyderabad', showCity: more.showCity ?? true,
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
    expect(await open(w.mediaUrl)).toBe(200);
    expect(await code(visitor.setLiked(id, true))).toBe('not_allowed');
    expect(await code(visitor.home())).toBe('not_allowed');
    expect((await visitorDb.from('notifications').select()).error).toBeTruthy();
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
    expect(await open((await visitor.work(id)).mediaUrl)).toBe(200);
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
});
