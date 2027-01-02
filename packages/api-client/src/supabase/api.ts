import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { KalaError, type ErrorCode, type Profile } from '@kala/types';
import { HOUR, REPORT_RULES, SEVERITY_ORDER, checkFile, diversify, groupNotifications, guideProgress, suggest, type RawNotification } from '@kala/business-logic';
import { TERMS_VERSION, appealWords, challengeFields, check, collectionFields, commentBody, complaintFields, connectionRequest, decisionWords, eventFields, messageBody, newWork, onboarding, profileUpdate, placeFields, reportFields, showcaseFields, suspensionFields, theatreFields, updateFields, username, workFields } from '@kala/schemas';
import type { ChallengeFields, TheatreFields } from '@kala/schemas';
import type { ArtistCard, HomeSections, NotificationView, ReportView, TheatreCard, WorkCard } from '@kala/types';
import { PAGE_SIZE, type KalaApi, type Search, type WorkSearch } from '../contract';

const LINK_SECONDS = 3600;
const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
  'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
};
interface Failure { message: string; code?: string; hint?: string | null; status?: number }

/** Turns a database error into one people can read. KALA's own rules carry a "kala:" hint. */
function readable(e: Failure): Error {
  if (e.hint?.startsWith('kala:')) return new KalaError(e.hint.slice(5) as ErrorCode, e.message);
  if (e.code === '42501') return new KalaError('not_allowed', 'You can’t do that. If you were signed out, sign in and try again.');
  if (e.code === 'PGRST301' || e.code === 'PGRST303') return new KalaError('signed_out', 'Your sign-in has expired. Sign in again.');
  if (e.code === '23503' || e.code === '22P02') return new KalaError('not_available', 'This content isn’t available.');
  if (e.code === '23514') return new KalaError('invalid', 'Please check what you entered.');
  return Object.assign(new Error(e.message), { cause: e });
}

export interface SupabaseOptions {
  /** Where the emailed link brings people back to, such as https://kala.example. */
  siteUrl: string;
  client?: SupabaseClient;
  /** Opens Google's page. The website goes there itself; the apps open the phone's browser. */
  openUrl?: (url: string) => void | Promise<void>;
  /** Where the counts of use come from. */
  platform?: 'web' | 'android' | 'ios';
  /** Phones can't send a Blob straight from the photo library, so the apps read its bytes first. */
  readFile?: (file: Blob) => Promise<ArrayBuffer>;
}

export function createSupabaseApi(url: string, publishableKey: string, options: SupabaseOptions): KalaApi {
  const db = options.client ?? createClient(url, publishableKey);
  const links = new Map<string, { url: string; until: number }>();

  const done = <T>(r: { data: T; error: Failure | null }): T => { if (r.error) throw readable(r.error); return r.data; };
  const uid = async () => {
    const id = (await db.auth.getSession()).data.session?.user.id;
    if (!id) throw new KalaError('signed_out', 'Sign in to do that.');
    return id;
  };

  /** Swaps every "works:<path>" and "avatars:<path>" in an answer for a link that expires. */
  async function open<T>(answer: T): Promise<T> {
    const wanted = new Map<string, Set<string>>();
    const visit = (v: unknown, swap: boolean): unknown => {
      if (typeof v === 'string') {
        const m = /^(works|avatars):([0-9a-f-]{36}\/.+)$/.exec(v);
        if (!m) return v;
        if (swap) return links.get(v)?.url ?? null;
        if ((links.get(v)?.until ?? 0) < Date.now()) wanted.set(m[1]!, (wanted.get(m[1]!) ?? new Set()).add(m[2]!));
        return v;
      }
      if (Array.isArray(v)) { const xs = v.map((x) => visit(x, swap)); return swap ? xs.filter((x) => x !== null) : xs; }
      if (v && typeof v === 'object') {
        const out: Record<string, unknown> = {};
        // Only these fields hold files, so text that looks like a path is left alone.
        for (const [k, x] of Object.entries(v)) out[k] = typeof x === 'object' || ['thumbUrl', 'mediaUrl', 'avatarUrl'].includes(k) ? visit(x, swap) : x;
        return out;
      }
      return v;
    };
    visit(answer, false);
    await Promise.all([...wanted].map(async ([bucket, paths]) => {
      const signed = done(await db.storage.from(bucket).createSignedUrls([...paths], LINK_SECONDS));
      for (const s of signed ?? []) if (s.path && s.signedUrl) links.set(`${bucket}:${s.path}`, { url: s.signedUrl, until: Date.now() + (LINK_SECONDS - 600) * 1000 });
    }));
    return visit(answer, true) as T;
  }
  const call = async <T>(fn: string, args: object = {}) => done(await db.rpc(fn, args)) as T;
  const get = async <T>(fn: string, args: object = {}) => open(await call<T>(fn, args));

  const challengeRow = (input: ChallengeFields) => { const f = check(challengeFields, input); return { title: f.title, brief: f.brief, disciplines: f.disciplines, starts_at: f.startsAt, ends_at: f.endsAt, open_to_all: f.openToAll, minutes: f.minutes, needs: f.needs }; };
  const theatreRow = (input: TheatreFields) => { const f = check(theatreFields, input); return { name: f.name, kind: f.kind, about: f.about, city: f.city, visibility: f.visibility, needs_invite: f.needsInvite }; };
  const nameTaken = (e: Failure | null) => { if (e?.code === '23505') throw new KalaError('invalid', 'There’s already a theatre with that name.'); if (e) throw readable(e); };
  const filters = (s: Search) => ({ q: s.q ?? '', in_discipline: s.discipline ?? '', in_city: s.city ?? '', ...(s.page ? { skip: s.page * PAGE_SIZE } : {}) });
  const artists = async (s: Search, most = 60) => diversify(await get<ArtistCard[]>('discover_artists', { ...filters(s), most: s.page === undefined ? most : PAGE_SIZE }), (a) => a.disciplines[0]);
  const works = async (s: WorkSearch, most = 120) => diversify(await get<WorkCard[]>('discover_works', { ...filters(s), most: s.page === undefined ? most : PAGE_SIZE, ...(s.mood ? { in_mood: s.mood } : {}) }), (w) => w.discipline);
  const collections = (s: Search, most = 60) => get<Awaited<ReturnType<KalaApi['discoverCollections']>>>('discover_collections', { ...filters(s), most: s.page === undefined ? most : PAGE_SIZE });
  /** Adds or removes one of the caller's own rows. Adding twice is fine. */
  const mark = async (table: string, me: string, column: string, id: string, on: boolean) => {
    if (on) {
      const { error } = await db.from(table).insert({ [column]: id } as never);
      if (error && error.code !== '23505') throw readable(error);
    } else done(await db.from(table).delete().eq(me, await uid()).eq(column, id));
  };
  const upload = async (bucket: string, path: string, file: Blob) => {
    const { error } = await db.storage.from(bucket).upload(path, options.readFile ? await options.readFile(file) : file, { contentType: file.type, cacheControl: '3600' });
    if (error) throw new KalaError('invalid', /size|large/i.test(error.message) ? 'That file is too large.' : 'The upload didn’t finish. Check your connection and try again.');
    return path;
  };
  const removeFolder = async (bucket: string, me: string) => {
    for (;;) {
      const files = done(await db.storage.from(bucket).list(me, { limit: 100 })) ?? [];
      if (!files.length) return;
      const gone = done(await db.storage.from(bucket).remove(files.map((f) => `${me}/${f.name}`)));
      if (!gone?.length) throw new Error('Files could not be deleted.');
    }
  };

  return {
    async session() {
      const { data } = await db.auth.getSession();
      if (!data.session) return null;
      const me = await get<Profile | null>('me');
      if (!me) await db.auth.signOut({ scope: 'local' }); // The account was deleted elsewhere.
      // Google gives a name, so nobody has to type it again.
      if (me && !me.onboarded && !me.displayName) me.displayName = String(data.session.user.user_metadata['full_name'] ?? data.session.user.user_metadata['name'] ?? '').slice(0, 60);
      return me;
    },
    async googleReady() {
      try {
        const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: publishableKey } });
        if (!r.ok || !((await r.json()) as { external?: { google?: boolean } }).external?.google) return false;
        // Google can be switched on before its details are filled in. Then this answers with an error instead of sending people on to Google.
        const way = await fetch(`${url}/auth/v1/authorize?provider=google`, { redirect: 'manual' });
        return way.type === 'opaqueredirect' || way.status < 400;
      } catch { return false; }
    },
    async signInWithGoogle(returnTo) {
      const { data, error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: options.siteUrl + returnTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } });
      if (error || !data.url) throw error ?? new Error('Google sign-in gave no address.');
      if (options.openUrl) await options.openUrl(data.url); else globalThis.location.assign(data.url);
      return 'leaving';
    },
    setChoice: (kind, agreed, wording) => call('set_choice', { kind, agreed, wording }),
    async recordUse(events) { await db.rpc('record_use', { events, platform: options.platform ?? 'web' }); },
    async recordError(message, place, version) { await db.rpc('record_error', { message, place, version, platform: options.platform ?? 'web' }); },
    async signIn(email, returnTo) {
      const address = email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(address)) throw new KalaError('invalid', 'Enter a full email address.');
      const { error } = await db.auth.signInWithOtp({ email: address, options: { emailRedirectTo: options.siteUrl + returnTo } });
      if (error?.status === 429) throw new KalaError('rate_limited', 'Too many sign-in emails for now. Wait a few minutes and try again.');
      if (error) throw error.status === 400 || error.status === 422 ? new KalaError('invalid', 'We couldn’t send a link to that address. Check it and try again.') : error;
      return 'check_email';
    },
    onSessionChange(changed) {
      const { data } = db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') changed(); });
      return () => data.subscription.unsubscribe();
    },
    async signOut() { links.clear(); await db.auth.signOut({ scope: 'local' }); },
    usernameAvailable: async (name) => username.safeParse(name).success && call<boolean>('username_available', { name }),
    async completeOnboarding(input) {
      const f = check(onboarding, input);
      return get<Profile>('complete_onboarding', {
        new_username: f.username, new_display_name: f.displayName, new_role: f.role, new_stage_roles: f.stageRoles ?? [], new_bio: f.bio, new_city: f.city, new_show_city: f.showCity,
        new_disciplines: f.disciplines, new_interests: f.interests, adult: true, // The database still wants it, and stores it nowhere.
        accepted_terms: TERMS_VERSION,
      });
    },
    recordVisit: () => call('record_visit'),
    recordArrival: (via) => call('record_arrival', { via }),
    async updateProfile(patch) {
      const f = check(profileUpdate, patch);
      const row = { display_name: f.displayName, bio: f.bio, city: f.city, show_city: f.showCity, link: f.link, disciplines: f.disciplines, interests: f.interests, stage_roles: f.stageRoles, show_theatres: f.showTheatres };
      done(await db.from('profiles').update(row).eq('id', await uid()));
    },
    setPinned: (work, pinned) => call('set_spotlight', { work, pinned }),
    mySpotlight: () => call('my_spotlight'),
    async setAvatar(image) {
      if (image && checkFile(image) !== 'image') throw new KalaError('invalid', 'Choose an image for your photo.');
      const me = await uid();
      const before = done(await db.from('profiles').select('avatar_path').eq('id', me).single())?.avatar_path as string | null;
      const path = image && await upload('avatars', `${me}/${crypto.randomUUID()}.jpg`, image);
      done(await db.from('profiles').update({ avatar_path: path }).eq('id', me));
      if (before) await db.storage.from('avatars').remove([before]);
    },
    async setNotificationMuted(kind, muted) {
      const me = (await call<Profile | null>('me'))!;
      done(await db.from('profiles').update({ muted_notifications: [...me.mutedNotifications.filter((k) => k !== kind), ...(muted ? [kind] : [])] }).eq('id', me.id));
    },
    exportData: async () => JSON.stringify(await call('export_my_data'), null, 2),
    async deleteAccount() {
      const me = await uid();
      await removeFolder('works', me);
      await removeFolder('avatars', me);
      await call('delete_my_account');
      links.clear();
      await db.auth.signOut({ scope: 'local' });
    },

    featured: () => get('featured'),
    async home() {
      const [forYou, people, cs, rest] = await Promise.all([works({}, 60), artists({}, 6), collections({}, 4),
        get<Omit<HomeSections, 'forYou' | 'artists' | 'collections'>>('home_sections')]);
      return { forYou: forYou.slice(0, 9), artists: people, collections: cs, ...rest };
    },
    happenings: () => get('happenings'),
    updates: (theatre) => get('updates_from', { theatre: theatre ?? null }),
    async postUpdate(input, theatreId) { const f = check(updateFields, input); done(await db.from('updates').insert({ kind: f.kind, body: f.body, link: f.link, theatre_id: theatreId ?? null })); },
    async deleteUpdate(id) { done(await db.from('updates').delete().eq('id', id)); },
    events: (theatre) => get('events', { theatre: theatre ?? null }),
    saveEvent(theatre, input, event) { const f = check(eventFields, input); return call('save_event', { theatre, new_title: f.title, new_about: f.about, new_place: f.place, new_starts_at: f.startsAt, event: event ?? null }); },
    callOffEvent: (event, off) => call('call_off_event', { event, off }),
    setGoing: (event, on) => call('set_going', { event, on_: on }),
    cities: () => call('cities'),
    discoverArtists: (s) => artists(s),
    discoverWorks: (s) => works(s),
    discoverCollections: (s) => collections(s),
    notInterested: (id) => mark('not_interested', 'user_id', 'person_id', id, true),

    async suggestions() {
      const [me, people, theatres] = await Promise.all([call<Profile>('me'), artists({}, 6), get<TheatreCard[]>('theatres')]);
      return suggest(me, people, theatres);
    },
    videos: () => get('videos'),
    work: (id) => get('work_page', { work: id }),
    async sendFile({ file, thumb, seconds }) {
      const kind = checkFile(file, seconds), me = await uid(), id = crypto.randomUUID();
      // Both at once: on a phone connection, two trips one after the other take twice as long.
      const [full, small] = await Promise.allSettled([upload('works', `${me}/${id}.${EXTENSION[file.type] ?? 'bin'}`, file), thumb ? upload('works', `${me}/${id}-thumb.jpg`, thumb) : null]);
      if (full.status === 'fulfilled' && small.status === 'fulfilled') return { id, kind, mediaPath: full.value, thumbPath: small.value };
      const half = [full, small].flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []));
      if (half.length) await db.storage.from('works').remove(half).catch(() => {});
      throw [full, small].find((r) => r.status === 'rejected')!.reason;
    },
    async dropFile({ id, mediaPath, thumbPath }) {
      if (done(await db.from('works').select('id').eq('id', id).eq('owner_id', await uid()))!.length) return; // It's in use. When that can't be checked, nothing is deleted.
      done(await db.storage.from('works').remove([mediaPath, ...(thumbPath ? [thumbPath] : [])]));
    },
    async createWork({ file, thumb, width, height, seconds, sent: ahead, withIds = [], ...fields }) {
      const f = check(newWork, fields);
      if (!file && !ahead && !f.body) throw new KalaError('invalid', 'Write something first.');
      const sent = ahead ?? (file && await this.sendFile({ file, thumb, seconds })), id = sent?.id ?? crypto.randomUUID();
      try {
        const { error } = await db.from('works').insert({
          id, title: f.title, description: f.description, discipline: f.discipline, tags: f.tags, media_kind: sent?.kind ?? 'text', width, height,
          no_ai_training: f.noAiTraining, ...(f.ai ? { ai: f.ai } : {}), ownership_confirmed: f.ownershipConfirmed, media_path: sent?.mediaPath ?? null, thumb_path: sent?.thumbPath ?? null,
          body: sent ? '' : f.body, theatre_id: f.theatreId, members_only: f.membersOnly ?? false, challenge_id: f.challengeId, interprets_id: f.interpretsId, wants_feedback: f.wantsFeedback ?? false, ...(f.placeId ? { place_id: f.placeId } : {}),
        });
        // Trying again after an answer got lost on the way: the work is up already.
        if (error && !(ahead && error.code === '23505' && error.message.includes('works_pkey'))) throw readable(error);
        if (f.meaning) try { await call('set_meaning', { work: id, words: f.meaning }); } catch (e) { await db.from('works').delete().eq('id', id); throw e; }
        // The work is up either way. Someone who can't be asked can be asked again from its page.
        await Promise.allSettled(withIds.map((person) => call('ask_maker', { work: id, person })));
      } catch (e) {
        if (sent && !ahead) await this.dropFile(sent).catch(() => {}); // Leave no half-saved work behind. Files sent ahead stay for another try.
        throw e;
      }
      return id;
    },
    async updateWork(id, fields) {
      const f = check(workFields, fields);
      done(await db.from('works').update({ title: f.title, description: f.description, discipline: f.discipline, tags: f.tags, no_ai_training: f.noAiTraining, ...(f.ai ? { ai: f.ai } : {}), body: f.body, members_only: f.membersOnly, wants_feedback: f.wantsFeedback, place_id: f.placeId }).eq('id', id));
      if (f.meaning !== undefined) await call('set_meaning', { work: id, words: f.meaning });
    },
    async deleteWork(id) {
      const gone = done(await db.from('works').delete().eq('id', id).eq('owner_id', await uid()).select('media_path, thumb_path')) as { media_path: string | null; thumb_path: string | null }[] | null;
      const files = gone?.flatMap((w) => [w.media_path, w.thumb_path].filter((p) => p !== null)) ?? [];
      if (files.length) await db.storage.from('works').remove(files);
    },
    unlinkInterpretation: (work) => call('unlink_interpretation', { work }),
    setLiked: (id, on) => mark('likes', 'user_id', 'work_id', id, on),
    askMaker: (work, person) => call('ask_maker', { work, person }),
    answerMaker: (work, accept) => call('answer_maker', { work, accept }),
    removeMaker: (work, person) => call('remove_maker', { work, person }),
    setFeeling: (work, how) => call('set_feeling', { work, how }),
    async shareView(work_id, body) { done(await db.from('comments').insert({ work_id, body: check(commentBody, body), is_view: true })); },
    async addComment(work_id, body, parentId) { done(await db.from('comments').insert({ work_id, body: check(commentBody, body), parent_id: parentId ?? null })); },
    async deleteComment(id) { done(await db.from('comments').delete().eq('id', id)); },

    challenges: () => get('challenges'),
    challenge: (id) => get('challenge_page', { challenge: id }),
    async createChallenge(input, theatreId) {
      const id = crypto.randomUUID();
      done(await db.from('challenges').insert({ id, theatre_id: theatreId ?? null, ...challengeRow(input) }));
      return id;
    },
    async updateChallenge(id, input) { done(await db.from('challenges').update(challengeRow(input)).eq('id', id)); },
    async deleteChallenge(id) { done(await db.from('challenges').delete().eq('id', id)); },
    castVote: (challenge, work) => call('cast_vote', { challenge, work }),
    featureChallenge: (challenge, featured) => call('feature_challenge', { challenge, featured }),
    setExample: (challenge, work) => call('set_example', { challenge, work }),
    winners: () => get('winners'),
    theatres: () => get('theatres'),
    theatre: (id) => get('theatre_page', { theatre: id }),
    async createTheatre(input, partOf) {
      const id = crypto.randomUUID();
      nameTaken((await db.from('theatres').insert({ id, ...theatreRow(input), ...(partOf && { part_of: partOf }) })).error);
      return id;
    },
    async updateTheatre(id, input) { nameTaken((await db.from('theatres').update(theatreRow(input)).eq('id', id)).error); },
    async deleteTheatre(id) { done(await db.from('theatres').delete().eq('id', id)); },
    joinTheatre: (theatre, code) => call('join_theatre', { theatre, code: code ?? '' }),
    leaveTheatre: (theatre) => call('leave_theatre', { theatre }),
    releaseClub: (club) => call('release_club', { club }),
    setStar: (theatre, star) => call('set_star', { theatre, work: star?.kind === 'work' ? star.id : null, challenge: star?.kind === 'challenge' ? star.id : null }),
    setTheatreRole: (theatre, person, new_role) => call('set_theatre_role', { theatre, person, new_role }),
    setPicked: (work, pick) => call('set_picked', { work, pick }),
    launchNumbers: () => call('launch_numbers'),
    setFounding: (person, founding) => call('set_founding', { person, founding }),

    showcases: () => get('showcases'),
    showcase: (id) => get('showcase_page', { showcase: id }),
    saveShowcase(theatre, input, id) { const f = check(showcaseFields, input); return call('save_showcase', { showcase: id ?? null, theatre, new_title: f.title, new_statement: f.statement, opens: f.opensAt, closes: f.closesAt, rooms: f.rooms }); },
    async deleteShowcase(id) { done(await db.from('showcases').delete().eq('id', id)); },
    async leaveShowcase(id, workId) { done(await db.from('showcase_works').delete().eq('showcase_id', id).eq('work_id', workId)); },
    places: (theatre, s) => get('places', { theatre, in_discipline: s?.discipline ?? '' }),
    place: (id) => get('place_page', { place: id }),
    savePlace(theatre, input, id) { const f = check(placeFields, input); return call('save_place', { theatre, new_name: f.name, new_x: f.x, new_y: f.y, place: id ?? null }); },
    deletePlace: (id) => call('delete_place', { place: id }),
    myCollections: (workId) => get('my_collections', { work: workId ?? null }),
    collection: (id) => get('collection_page', { collection: id }),
    async createCollection(fields, firstWorkId) {
      const f = check(collectionFields, fields), id = crypto.randomUUID();
      done(await db.from('collections').insert({ id, title: f.title, description: f.description, is_public: f.isPublic, theatre_id: f.theatreId }));
      if (firstWorkId) done(await db.from('collection_items').insert({ collection_id: id, work_id: firstWorkId }));
      return id;
    },
    async updateCollection(id, fields) {
      const f = check(collectionFields, fields);
      done(await db.from('collections').update({ title: f.title, description: f.description, is_public: f.isPublic }).eq('id', id));
    },
    async deleteCollection(id) { done(await db.from('collections').delete().eq('id', id)); },
    async setInCollection(collection_id, work_id, included) {
      if (!included) return void done(await db.from('collection_items').delete().eq('collection_id', collection_id).eq('work_id', work_id));
      const { error } = await db.from('collection_items').insert({ collection_id, work_id });
      if (error && error.code !== '23505') throw readable(error);
    },
    reorderCollection: (collection, ids) => call('reorder_collection', { collection, works: ids }),

    profile: (name) => get('profile_page', { name }),
    setFollowing: (id, on) => mark('follows', 'follower_id', 'followed_id', id, on),
    requestConnection(person, r) { const f = check(connectionRequest, r); return call('request_connection', { person, why: f.reason, message: f.note }); },
    respondConnection: (request, accept) => call('respond_connection', { request, accept }),
    removeConnection: (request) => call('remove_connection', { request }),
    connections: () => get('my_connections'),
    setBlocked: (id, on) => mark('blocks', 'blocker_id', 'blocked_id', id, on),
    blocked: () => get('my_blocked'),

    conversations: () => get('conversations'),
    conversation: (name, most) => get('conversation', { name, most }),
    async sendMessage(person, body) { await call('send_message', { person, message: check(messageBody, body) }); },
    markConversationRead: (person) => call('mark_conversation_read', { person }),

    async guide() {
      const me = await uid(), rows = async <T>(q: PromiseLike<{ data: unknown; error: Failure | null }>) => (done(await q) ?? []) as T[];
      const own = done(await db.from('profiles').select('username').eq('id', me).single())!.username as string;
      const [page, mates, sent, others, felt, said, heard, answers] = await Promise.all([
        call<{ works: WorkCard[]; followingCount: number; connectionCount: number }>('profile_page', { name: own }),
        rows(db.from('theatre_members').select('theatre_id').eq('user_id', me).neq('role', 'removed').limit(1)),
        call<{ outgoing: unknown[] }>('my_connections'),
        rows<{ id: string; owner: { username: string } }>(db.from('works').select('id, owner:profiles!works_owner_id_fkey(username)').neq('owner_id', me).eq('hidden', false).order('created_at', { ascending: false }).limit(60)),
        rows<{ work_id: string }>(db.from('likes').select('work_id, works!inner(owner_id)').eq('user_id', me).neq('works.owner_id', me).order('created_at', { ascending: false }).limit(60)),
        rows<{ work_id: string }>(db.from('comments').select('work_id, works!inner(owner_id)').eq('author_id', me).eq('is_view', true).neq('works.owner_id', me).order('created_at', { ascending: false }).limit(60)),
        rows<{ id: string; work_id: string }>(db.from('comments').select('id, work_id, works!inner(owner_id)').eq('works.owner_id', me).eq('is_view', true).neq('author_id', me).order('created_at', { ascending: false }).limit(60)),
        rows<{ parent_id: string }>(db.from('comments').select('parent_id, works!inner(owner_id)').eq('works.owner_id', me).eq('author_id', me).not('parent_id', 'is', null).order('created_at', { ascending: false }).limit(200)),
      ]);
      const answered = new Set(answers.map((r) => r.parent_id));
      return guideProgress({
        mine: page.works.filter((w) => w.ownerId === me), others: others.map((w) => ({ id: w.id, by: w.owner.username })),
        felt: felt.map((l) => l.work_id), said: said.map((c) => c.work_id), waiting: heard.filter((c) => !answered.has(c.id)).map((c) => c.work_id),
        replied: heard.some((c) => answered.has(c.id)), inTheatre: mates.length > 0, metSomeone: page.followingCount + page.connectionCount + sent.outgoing.length > 0,
      });
    },
    badges: () => call('badges'),
    async notifications() {
      const rows = await get<(RawNotification & { actor: Profile | null; work: WorkCard | null })[]>('my_notifications');
      const byId = new Map(rows.map((r) => [r.id, r]));
      return groupNotifications(rows).map((g): NotificationView => {
        const n = byId.get(g[0]!.id)!;
        return { id: n.id, kind: n.kind, createdAt: n.createdAt, read: n.read, text: n.text ?? undefined, work: n.work ?? undefined, actors: g.flatMap((x) => byId.get(x.id)!.actor ?? []) };
      });
    },
    markNotificationsRead: () => call('mark_notifications_read'),

    report(kind, target, input) { const f = check(reportFields, input); return call('report', { kind, target, why: f.reason, message: f.note }); },
    async reports() {
      const rows = await get<Omit<ReportView, 'severity' | 'overdue'>[]>('open_reports');
      return rows.map((r): ReportView => ({ ...r, work: r.work ?? undefined, severity: REPORT_RULES[r.reason].severity, overdue: Date.now() - Date.parse(r.createdAt) > REPORT_RULES[r.reason].targetHours * HOUR }))
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.createdAt.localeCompare(b.createdAt));
    },
    resolveReport: (report, action) => call('resolve_report', { report, hide: action === 'hide' }),
    standing: () => call('my_standing'),
    appeal: async (decision, words) => call('appeal', { decision, words: check(appealWords, words) }),
    fileComplaint: async (input) => call<number>('file_complaint', check(complaintFields, input)),
    complaintStatus: (number, email) => call('complaint_status', { number, email }),
    desk: () => get('moderation_desk'),
    decideAppeal: async (appeal, restore, words) => call('decide_appeal', { appeal, restore, words: check(decisionWords, words) }),
    answerComplaint: async (complaint, words) => call('answer_complaint', { complaint, words: check(decisionWords, words) }),
    findMembers: (q) => get('find_members', { q }),
    async suspend(person, input) { const f = check(suspensionFields, input); await call('suspend', { person, why: f.reason, message: f.note, days: f.days, extent: f.scope }); },
    takeReport: (report) => call('take_report', { report }),
    setHideAtOnce: (hide) => call('set_hide_at_once', { hide }),
    approveSuspension: (suspension) => call('approve_suspension', { suspension }),
    liftSuspension: async (person, words) => call('lift_suspension', { person, message: check(decisionWords, words) }),
    decisionLog: () => call('decision_log'),
    useNumbers: () => call('use_numbers'),
    setFeatured: (collection, feature) => call('set_featured', { collection, feature }),
  };
}
