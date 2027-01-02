import { z } from 'zod';
import { COMPLAINT_KINDS, CONNECTION_REASONS, DISCIPLINES, KalaError, REPORT_REASONS, ROLES, STAGE_ROLES, THEATRE_KINDS, type ComplaintKind, type ReportReason, type Role, type StageRole, type TheatreKind } from '@kala/types';

export const TERMS_VERSION = '2026-12-draft';

const tag = z.string().trim().transform((t) => t.replace(/^#/, '').toLowerCase()).pipe(z.string().min(1).max(30));

export const username = z.string().regex(/^[a-z0-9_]{3,20}$/, 'Use 3 to 20 lowercase letters, numbers or underscores.');

export const profileFields = z.object({
  displayName: z.string().trim().min(1, 'Add your name.').max(60, 'Keep your name under 60 characters.'),
  bio: z.string().trim().max(300, 'Keep your bio under 300 characters.'),
  city: z.string().trim().max(60, 'That city name is too long.'),
  showCity: z.boolean(),
  link: z.string().trim().max(200).refine((v) => v === '' || /^https?:\/\/\S+\.\S+$/.test(v), 'Links must start with https://'),
  disciplines: z.array(z.enum(DISCIPLINES)).min(1, 'Choose at least one art form.'),
  interests: z.array(z.string()).max(60),
});

const stageRoles = z.array(z.enum(Object.keys(STAGE_ROLES) as [StageRole, ...StageRole[]])).min(1, 'Choose artist, viewer or both.').transform((r) => [...new Set(r)]);

export const onboarding = profileFields.omit({ link: true }).extend({
  username,
  /** Artist, viewer or both. The phone app's older versions send `role` instead. */
  stageRoles: stageRoles.optional(),
  role: z.enum(Object.keys(ROLES) as [Role, ...Role[]]).optional(),
  /** No longer asked when joining. Older phone apps still send it. */
  adult: z.literal(true).optional(),
  terms: z.literal(true, { error: 'Please accept the Terms and Community Guidelines.' }),
}).transform((f) => ({ ...f, role: f.role ?? (!f.stageRoles || f.stageRoles.includes('performer') ? 'artist' as const : 'enthusiast' as const) }));
export type OnboardingInput = z.input<typeof onboarding>;

export const profileUpdate = profileFields.extend({
  stageRoles,
  showTheatres: z.boolean(),
}).partial();
export type ProfileUpdate = z.input<typeof profileUpdate>;

export const workFields = z.object({
  title: z.string().trim().min(1, 'Give your work a title.').max(120, 'Keep the title under 120 characters.'),
  description: z.string().trim().max(2000, 'Keep the description under 2,000 characters.'),
  discipline: z.enum(DISCIPLINES, { error: 'Choose an art form.' }),
  tags: z.array(tag).max(10, 'Use up to 10 tags.').transform((t) => [...new Set(t)]),
  noAiTraining: z.boolean(),
  ai: z.enum(['none', 'helped', 'made'], { error: 'Say how it was made.' }).optional(),
  wantsFeedback: z.boolean().optional(),
  /** What it means to the artist. Empty takes it away. */
  meaning: z.string().trim().max(1000, 'Keep what it means under 1,000 characters.').optional(),
  /** A place in the theatre it's shown in. Null takes it away. */
  placeId: z.string().nullish(),
  /** Only for work shared in a theatre. */
  membersOnly: z.boolean().optional(),
  /** Only for written pieces. */
  body: z.string().max(10000, 'Keep written pieces under 10,000 characters.').refine((t) => t.trim(), 'Write something first.').optional(),
});
export type WorkFields = z.input<typeof workFields>;

export const newWork = workFields.extend({
  ownershipConfirmed: z.literal(true, { error: 'Confirm that this is your own work.' }),
  theatreId: z.string().nullish().transform((v) => v ?? null),
  challengeId: z.string().nullish().transform((v) => v ?? null),
  interpretsId: z.string().nullish().transform((v) => v ?? null),
});
export type NewWorkFields = z.input<typeof newWork>;

export const challengeFields = z.object({
  title: z.string().trim().min(1, 'Name the challenge.').max(80, 'Keep the name under 80 characters.'),
  brief: z.string().trim().max(1000, 'Keep the prompt under 1,000 characters.'),
  disciplines: z.array(z.enum(DISCIPLINES)),
  startsAt: z.iso.datetime('Choose a first day.'),
  endsAt: z.iso.datetime('Choose a last day.'),
  openToAll: z.boolean(),
  minutes: z.number().int().min(1).max(10080).nullable(),
  needs: z.string().trim().max(80, 'Keep “what’s enough” under 80 characters.'),
}).refine((c) => c.endsAt > c.startsAt, 'The last day can’t be before the first.');
export type ChallengeFields = z.input<typeof challengeFields>;

export const theatreFields = z.object({
  name: z.string().trim().min(1, 'Name the theatre.').max(80, 'Keep the name under 80 characters.'),
  kind: z.enum(Object.keys(THEATRE_KINDS) as [TheatreKind, ...TheatreKind[]]),
  about: z.string().trim().max(1000, 'Keep the description under 1,000 characters.'),
  city: z.string().trim().max(60, 'That city name is too long.'),
  visibility: z.enum(['public', 'members']),
  needsInvite: z.boolean(),
});
export type TheatreFields = z.input<typeof theatreFields>;

export const collectionFields = z.object({
  title: z.string().trim().min(1, 'Name your collection.').max(80, 'Keep the name under 80 characters.'),
  description: z.string().trim().max(500, 'Keep the description under 500 characters.'),
  isPublic: z.boolean(),
  /** Only when it's made: the theatre that will curate it together. */
  theatreId: z.string().nullish().transform((v) => v ?? null),
});
export type CollectionFields = z.input<typeof collectionFields>;

const spot = z.number().min(0).max(1).nullish().transform((v) => v ?? null);
export const placeFields = z.object({
  name: z.string().trim().min(1, 'Name the place.').max(40, 'Keep the name under 40 characters.'),
  x: spot, y: spot,
}).refine((p) => (p.x === null) === (p.y === null), 'Choose a spot on the map.');
export type PlaceFields = z.input<typeof placeFields>;

export const showcaseFields = z.object({
  title: z.string().trim().min(1, 'Name the showcase.').max(80, 'Keep the name under 80 characters.'),
  statement: z.string().trim().max(1000, 'Keep the introduction under 1,000 characters.'),
  opensAt: z.iso.datetime('Choose a first day.'),
  closesAt: z.iso.datetime('Choose a last day.').nullable(),
  rooms: z.array(z.object({ workId: z.string(), label: z.string().trim().max(300, 'Keep each label under 300 characters.') })).min(1, 'Choose at least one work.').max(40, 'A showcase holds up to 40 works.'),
}).refine((s) => !s.closesAt || s.closesAt > s.opensAt, 'The last day can’t be before the first.');
export type ShowcaseFields = z.input<typeof showcaseFields>;

export const commentBody = z.string().trim().min(1, 'Write something first.').max(1000, 'Keep comments under 1,000 characters.');

export const updateFields = z.object({
  kind: z.enum(['update', 'news']),
  body: z.string().trim().min(1, 'Write something first.').max(1000, 'Keep it under 1,000 characters.'),
  link: z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Enter a full link, starting with https://.' }).max(500, 'That link is too long.')]),
}).refine((u) => u.kind === 'update' || u.link !== '', 'Add the link to the story.').refine((u) => u.kind === 'update' || u.body.length <= 200, 'Keep the headline under 200 characters.');
export type UpdateFields = z.input<typeof updateFields>;

export const eventFields = z.object({
  title: z.string().trim().min(1, 'Name the event.').max(80, 'Keep the name under 80 characters.'),
  about: z.string().trim().max(500, 'Keep it under 500 characters.'),
  place: z.string().trim().min(1, 'Say where it is.').max(80, 'Keep the place under 80 characters.'),
  startsAt: z.iso.datetime({ offset: true, error: 'Choose a day and a time.' }).refine((t) => Date.parse(t) > Date.now(), 'Choose a time that’s still to come.').refine((t) => Date.parse(t) < Date.now() + 365 * 86_400_000, 'Choose a time in the next year.'),
});
export type EventFields = z.input<typeof eventFields>;

export const messageBody = z.string().trim().min(1, 'Write something first.').max(2000, 'Keep messages under 2,000 characters.');

export const connectionRequest = z.object({
  reason: z.enum(CONNECTION_REASONS),
  note: z.string().trim().max(300, 'Keep your note under 300 characters.'),
});
export type ConnectionRequest = z.input<typeof connectionRequest>;

export const reportFields = z.object({
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
  note: z.string().trim().max(1000),
});
export type ReportFields = z.input<typeof reportFields>;

/** Parses, or throws a KalaError carrying the first problem in plain language. */
export function check<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  throw new KalaError('invalid', r.error.issues[0]?.message ?? 'Please check what you entered.');
}

const reply = (empty: string) => z.string().trim().min(1, empty).max(2000, 'Keep it under 2,000 characters.');
export const appealWords = reply('Write why you see it differently.');
export const decisionWords = reply('Write a line about why. The person reads it.');
export const suspensionFields = z.object({
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
  note: z.string().trim().min(1, 'Write a line about why. The person reads it.').max(1000, 'Keep it under 1,000 characters.'),
  /** Null asks for good, which takes a second moderator. */
  days: z.number().int().min(1).max(365).nullable(),
  scope: z.enum(['everything', 'posting']).default('everything'),
}).refine((f) => f.scope === 'everything' || f.days !== null, 'Choose how many days they can’t post.');
export type SuspensionFields = z.input<typeof suspensionFields>;
export const complaintFields = z.object({
  kind: z.enum(Object.keys(COMPLAINT_KINDS) as [ComplaintKind, ...ComplaintKind[]], { error: 'Choose what it’s about.' }),
  name: z.string().trim().min(1, 'Add your name.').max(100, 'Keep your name under 100 characters.'),
  email: z.string().trim().max(200).regex(/^\S+@\S+\.\S+$/, 'Enter a full email address.'),
  link: z.string().trim().max(500, 'That link is too long.'),
  details: z.string().trim().min(1, 'Tell us what happened.').max(4000, 'Keep it under 4,000 characters.'),
});
export type ComplaintFields = z.input<typeof complaintFields>;
