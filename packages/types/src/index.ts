export const DISCIPLINES = [
  'Painting and drawing', 'Photography', 'Music', 'Dance', 'Sculpture', 'Digital art',
  'Illustration', 'Film and animation', 'Literature and poetry', 'Craft and design',
] as const;
export type Discipline = (typeof DISCIPLINES)[number];

export const INTERESTS = [
  'Watercolour', 'Oil painting', 'Ink', 'Portraits', 'Landscape', 'Abstract', 'Street photography',
  'Monochrome', 'Architecture', 'Nature', 'Old city', 'Monsoon', 'Carnatic', 'Hindustani', 'Folk',
  'Ambient', 'Kuchipudi', 'Contemporary dance', 'Ceramics', 'Kalamkari', 'Cheriyal', 'Rangoli',
  'Geometry', 'Typography', 'Comics', 'Animation', 'Short film', 'Telugu poetry', 'Storytelling',
  'Everyday life', 'Textiles', 'Colour',
] as const;

export const ROLES = {
  artist: 'Artist',
  enthusiast: 'Art lover',
  learner: 'Student or emerging creator',
  organisation: 'Art organisation',
} as const;
export type Role = keyof typeof ROLES;
/** The one choice people make when they join, and can change in Settings: artist, viewer or both. Directors aren't chosen: they run a theatre.
 *  `role` above is what older versions of the app still send and read. */
export const STAGE_ROLES = { performer: 'Artist', audience: 'Viewer' } as const;
export type StageRole = keyof typeof STAGE_ROLES;
/** Earned by taking part, by watching as much as by making. Challenge wins are shown separately. */
export const BADGES = {
  founding: ['Founding member', 'Here from the very beginning'],
  front_row: ['Front row', 'Appreciated or commented on 10 works by other people'],
  curator: ['Curator', 'Made a public collection of 5 works or more'],
  interpreter: ['First interpretation', 'Answered someone’s work with one of their own'],
  debut: ['Debut', 'Shared a first work with everyone'],
} as const;
export type Badge = keyof typeof BADGES;

export const CONNECTION_REASONS = [
  'I like your work', 'I want to collaborate', 'I would like feedback',
  'I want to learn from you', 'I’m interested in your creative community',
] as const;
export type ConnectionReason = (typeof CONNECTION_REASONS)[number];

export const REPORT_REASONS = {
  child_safety: 'Sexual content involving a minor',
  sexual: 'Nudity or sexual content of a real person',
  harassment: 'Harassment, threats or hate',
  stolen: 'Stolen art or copyright',
  ai_undisclosed: 'AI work that isn’t labelled',
  spam: 'Spam or a scam',
  other: 'Something else',
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
export type ReportTarget = 'work' | 'comment' | 'profile' | 'theatre' | 'message';
/** What someone without an account can complain about. */
export const COMPLAINT_KINDS = {
  intimate: 'An intimate picture or video of me, or of a child',
  order: 'A court or government order',
  copyright: 'My work, used without my permission',
  privacy: 'My personal information',
  other: 'Something else',
} as const;
export type ComplaintKind = keyof typeof COMPLAINT_KINDS;
export type Severity = 'critical' | 'high' | 'medium' | 'low';

export const NOTIFICATION_KINDS = {
  follow: 'New followers',
  like: 'Likes on your work',
  comment: 'Comments and replies',
  collect: 'Your work added to a collection',
  interpretation: 'Interpretations of your work',
  picked: 'Your work being picked',
  connection_request: 'Connection requests',
  connection_accepted: 'Accepted connections',
  maker_request: 'Requests to make something together',
  maker_accepted: 'People joining your work',
  showcase: 'Your work being shown in a showcase',
  report_outcome: 'Outcomes of your reports',
  content_hidden: 'Moderation of your work',
} as const;
export type NotificationKind = keyof typeof NOTIFICATION_KINDS;

/** A like with a word. The order is the order people see. */
export const FEELINGS = {
  moved: 'Moved me', smile: 'Made me smile', calm: 'Calmed me', think: 'Made me think', create: 'Makes me want to create',
} as const;
export type Feeling = keyof typeof FEELINGS;
/** The word for a work's mood, in the order of the dial. After them comes 'New', for works nobody has responded to yet. */
export const MOODS: Record<Feeling, string> = { calm: 'Calm', moved: 'Tender', smile: 'Joyful', create: 'Bold', think: 'Curious' };

export type FileKind = 'image' | 'audio' | 'video';
/** "text" is a written piece, which has no file. */
export type MediaKind = FileKind | 'text';

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  stageRoles: StageRole[];
  /** Only on the caller's own session. They can read why, reply, take their data and leave. */
  suspended?: boolean;
  /** Only on the caller's own session: they agreed to be counted in usage numbers. */
  countUse?: boolean;
  /** Whether other people see their theatres and clubs on their profile. */
  showTheatres: boolean;
  bio: string;
  city: string;
  showCity: boolean;
  link: string;
  disciplines: Discipline[];
  interests: string[];
  avatarUrl: string | null;
  isFounding: boolean;
  isAdmin: boolean;
  onboarded: boolean;
  termsAcceptedAt: string | null;
  termsVersion: string | null;
  mutedNotifications: NotificationKind[];
  createdAt: string;
}

/** What the artist chooses. */
export const AI_USES = { none: 'Made by me', helped: 'Made with AI help', made: 'Made by AI' } as const;
export type AiUse = keyof typeof AI_USES;
/** What everyone else reads. */
export const AI_LABELS: Record<AiUse, string> = { none: 'Made without AI', helped: 'Made with AI help', made: 'Made by AI' };
export interface Work {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  discipline: Discipline;
  tags: string[];
  mediaKind: MediaKind;
  width: number;
  height: number;
  noAiTraining: boolean;
  /** How it was made. Empty for work shared before KALA asked. */
  ai?: AiUse | null;
  /** The artist would like to hear what works and what to try. */
  wantsFeedback: boolean;
  ownershipConfirmed: boolean;
  hidden: boolean;
  /** The words of a written piece, and empty for everything else. Cards carry only the start. */
  body: string;
  /** The challenge this was made for. */
  challengeId: string | null;
  /** The theatre it was shared in. */
  theatreId: string | null;
  /** Only members of its theatre can see it. */
  membersOnly: boolean;
  /** Chosen by the theatre's directors, or by KALA from one of its own challenges. */
  picked: boolean;
  /** The other person's work that this one answers. */
  interpretsId: string | null;
  createdAt: string;
}

export interface WorkCard extends Work {
  owner: Profile;
  /** People who made it with the owner and said yes to their name on it. */
  makers: Profile[];
  theatre: { id: string; name: string } | null;
  challenge: { id: string; title: string } | null;
  /** Null when the original is gone or can't be seen. */
  interprets: { id: string; title: string; by: string } | null;
  /** Null for written pieces, and when an audio or video work has no cover image. */
  thumbUrl: string | null;
  likeCount: number;
  liked: boolean;
  /** The caller's own. Null for a plain like, or none. */
  feeling: Feeling | null;
  /** What most people felt, or null until somebody has felt something. MOODS has the word for it. */
  mood: Feeling | null;
  /** Where the artist says it belongs, on their theatre's map. */
  place: { id: string; name: string } | null;
  /** The artist wrote what it means to them. */
  hasMeaning: boolean;
  /** The caller has chosen a feeling or said what they saw. That opens the artist's meaning. */
  answered: boolean;
  collected: boolean;
  reason?: string;
}

export interface Comment {
  id: string;
  workId: string;
  authorId: string;
  parentId: string | null;
  body: string;
  createdAt: string;
}
export interface CommentView extends Comment { author: Profile; replies: CommentView[] }

export interface WorkDetail extends WorkCard {
  /** Null for written pieces. */
  mediaUrl: string | null;
  /** The caller made this with its owner. */
  isMaker: boolean;
  /** The owner has asked the caller to put their name on it. */
  askedToMake: boolean;
  /** Asked, and yet to answer. Only the owner receives them. */
  asked: Profile[];
  showcases: { id: string; title: string }[];
  original: WorkCard | null;
  interpretations: WorkCard[];
  /** Most felt first. */
  feelings: { feeling: Feeling; count: number }[];
  /** What it means to the artist. Null when they haven't said, and until the caller has said what they saw. */
  meaning: string | null;
  /** What the caller saw. It's a comment that answers one question, so it's deleted and reported as one. */
  myView: CommentView | null;
  /** What others saw. Empty until the caller has answered; the artist always sees them. `feeling` is there for the artist only. */
  views: (CommentView & { feeling: Feeling | null })[];
  /** People who chose a feeling and wrote nothing, newest first. Empty for everyone but the artist and those who made it with them. */
  felt: { person: Profile; feeling: Feeling; at: string }[];
  viewCount: number;
  comments: CommentView[];
  /** Leaves out views and the replies to them. */
  commentCount: number;
  inCollections: CollectionCard[];
  moreByOwner: WorkCard[];
}

export interface Collection {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  /** The theatre that curates it together. Null for a personal one. */
  theatreId: string | null;
  /** For a theatre's collection, this follows the theatre. */
  isPublic: boolean;
  featured: boolean;
  createdAt: string;
}
export interface CollectionCard extends Collection {
  owner: Profile;
  theatre: { id: string; name: string } | null;
  /** Members add works to their theatre's collections, and take out their own. */
  canAdd: boolean;
  canManage: boolean;
  count: number;
  covers: string[];
  containsWork?: boolean;
  reason?: string;
}
export interface CollectionDetail extends CollectionCard {
  works: WorkCard[];
  /** Who chose each work, by its id. Empty for a personal collection. */
  addedBy: Record<string, { id: string; name: string }>;
}

export type ConnectionState = 'none' | 'incoming' | 'outgoing' | 'connected';
export interface ConnectionView {
  id: string;
  person: Profile;
  reason: ConnectionReason;
  note: string;
  createdAt: string;
}

export interface Message { id: string; mine: boolean; body: string; createdAt: string }
export interface ConversationCard {
  person: Profile;
  /** Null when they're connected and nobody has written yet. */
  last: Message | null;
  unread: number;
  /** False once the connection has ended. What was written stays readable. */
  canSend: boolean;
}
export interface Conversation {
  person: Profile;
  canSend: boolean;
  /** Oldest first. */
  messages: Message[];
  hasMore: boolean;
}

/** A video someone shared, ready to play. */
export interface VideoCard extends WorkCard { mediaUrl: string }

export interface ArtistCard extends Profile {
  followerCount: number;
  following: boolean;
  connection: ConnectionState;
  reasons: string[];
  score: number;
  recentWorks: WorkCard[];
}

export interface ProfileDetail extends ArtistCard {
  followingCount: number;
  connectionCount: number;
  mutuals: Profile[];
  /** The ones the viewer is allowed to know about. Empty for others unless `showTheatres`. */
  theatres: { id: string; name: string; role: TheatreRole }[];
  /** Up to three works they put at the top, theirs or other people's. */
  spotlight: WorkCard[];
  badges: Badge[];
  wins: Win[];
  works: WorkCard[];
  collections: CollectionCard[];
  isMe: boolean;
}

export interface NotificationView {
  id: string;
  kind: NotificationKind;
  actors: Profile[];
  work?: WorkCard;
  text?: string;
  createdAt: string;
  read: boolean;
}

export interface ReportView {
  id: string;
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  note: string;
  severity: Severity;
  overdue: boolean;
  createdAt: string;
  reporter: Profile;
  owner: Profile;
  work?: WorkCard;
  excerpt: string;
  /** The work was hidden at once, until somebody looks. */
  held?: boolean;
  /** Decisions against the owner in the past year that still stand, and those about copyright. */
  strikes?: number;
  copyrightStrikes?: number;
  ownerSuspended?: boolean;
  /** The moderator who is on it. */
  takenBy?: string | null;
  /** Urgent reports by the reporter that turned out to be wrong, in the past year. */
  wrongReports?: number;
  mine?: boolean;
}

export interface Challenge {
  id: string;
  title: string;
  brief: string;
  /** Empty when every art form is welcome. */
  disciplines: Discipline[];
  startsAt: string;
  endsAt: string;
  /** Null when it's for everyone on KALA. */
  theatreId: string | null;
  /** Lets people outside a public theatre take part. */
  openToAll: boolean;
  /** Roughly how long an answer takes. Null when nobody said. */
  minutes: number | null;
  /** What's enough to take part, such as "A phone camera is enough". */
  needs: string;
}
export interface ChallengeCard extends Challenge {
  /** Only the people running a challenge receive planned ones. */
  state: 'planned' | 'open' | 'ended';
  entryCount: number;
  entered: boolean;
  theatre: { id: string; name: string } | null;
  canEnter: boolean;
  canManage: boolean;
  covers: string[];
  /** The challenge of the week. At most one is. */
  featured: boolean;
  /** An answer chosen to show newcomers what one can look like. */
  example: WorkCard | null;
  /** Everyone who can enter has one vote, from the first day until two days after the last. */
  voting: boolean;
  votingEndsAt: string;
  voterCount: number;
  /** The work this member voted for. */
  myVote: string | null;
}
export interface ChallengeDetail extends ChallengeCard {
  works: WorkCard[];
  /** What the audience chose, once voting has closed. More than one when it's a tie. */
  audience: { workId: string; votes: number }[];
}
/** A work chosen in a challenge that's over: picked by the people running it, voted for by the audience, or both. */
export interface Win {
  work: WorkCard;
  challenge: { id: string; title: string };
  picked: boolean;
  /** Null when it isn't the audience's choice. */
  votes: number | null;
}

export const THEATRE_KINDS = {
  university: 'University or college', school: 'School', company: 'Company', city: 'City', arts: 'Art community', group: 'Club or group',
} as const;
export type TheatreKind = keyof typeof THEATRE_KINDS;
/** Directors run a theatre: its programme, its picks and its members. */
export type TheatreRole = 'director' | 'member';
/** A university, a company, a city or a group, with its own people, stages and challenges. */
export interface Theatre {
  id: string;
  name: string;
  kind: TheatreKind;
  about: string;
  city: string;
  /** Who can watch. */
  visibility: 'public' | 'members';
  /** People can only join with a link from a member. */
  needsInvite: boolean;
  hidden: boolean;
}
export interface TheatreCard extends Theatre {
  memberCount: number;
  /** Null for people who haven't joined. */
  role: TheatreRole | null;
  canManage: boolean;
  /** False for outsiders of a members-only theatre: they see its name and description, and nothing inside. */
  canWatch: boolean;
  /** Set for a club: the theatre it belongs to. */
  partOf: { id: string; name: string; joined: boolean; needsInvite: boolean } | null;
  /** Only members and moderators receive it. */
  inviteCode: string | null;
  covers: string[];
}
export interface TheatreDetail extends TheatreCard {
  /** What the directors put at the top. `starOf` finds it, or chooses for them. */
  star: { kind: 'work' | 'challenge'; id: string } | null;
  /** Up to three works the most people appreciated this week. */
  loved: WorkCard[];
  /** Smaller theatres inside this one. A club has none. */
  clubs: TheatreCard[];
  challenges: ChallengeCard[];
  collections: CollectionCard[];
  /** Newest first. Only directors receive planned ones. */
  showcases: ShowcaseCard[];
  works: WorkCard[];
  /** Empty for visitors who aren't signed in. */
  people: { person: Profile; role: TheatreRole }[];
}

/** A named spot in a theatre. x and y run from 0 to 1 across a drawn map: they aren't a real position. Null until a director chooses one. */
export interface Place { id: string; theatreId: string; name: string; x: number | null; y: number | null }
export interface PlaceCard extends Place {
  /** Works there that the caller can see. */
  count: number;
  /** The newest four. */
  latest: WorkCard[];
  canManage: boolean;
}
export interface PlaceDetail extends PlaceCard { theatre: { id: string; name: string } | null; works: WorkCard[] }

/** An exhibition a theatre puts on, with a page of its own. */
export interface ShowcaseCard {
  id: string;
  title: string;
  statement: string;
  opensAt: string;
  /** Null when it stays open. */
  closesAt: string | null;
  state: 'planned' | 'open' | 'past';
  theatre: { id: string; name: string } | null;
  canManage: boolean;
  count: number;
  covers: string[];
}
export interface ShowcaseDetail extends ShowcaseCard {
  /** One work to a room, in the order people walk through. `work.body` has all the words of a written piece. */
  rooms: { work: WorkCard; mediaUrl: string | null; label: string }[];
}

/** Someone to meet or somewhere to belong. A person comes with a hello to send through requestConnection. */
export type Suggestion =
  | { kind: 'person'; person: ArtistCard; why: string; reason: ConnectionReason; hello: string }
  | { kind: 'theatre'; theatre: TheatreCard; why: string };

export interface InterpretationPair { original: WorkCard; answer: WorkCard }

export interface HomeSections {
  challenges: ChallengeCard[];
  interpretations: InterpretationPair[];
  /** The ones the person belongs to, and the newest work in them. */
  theatres: TheatreCard[];
  fromTheatres: WorkCard[];
  forYou: WorkCard[];
  artists: ArtistCard[];
  following: WorkCard[];
  collections: CollectionCard[];
  newArtists: WorkCard[];
  trending: WorkCard[];
}

/** News from a theatre's directors, or from KALA itself when there's no theatre. "news" is a story on another website. */
export interface Update {
  id: string;
  kind: 'update' | 'news';
  body: string;
  link: string;
  createdAt: string;
  author: Profile;
  theatre: { id: string; name: string } | null;
  canDelete: boolean;
}
/** Something at a time and a place, in a theatre or a club. Only how many are going is ever shown, never who. */
export interface EventCard {
  id: string;
  theatre: { id: string; name: string };
  title: string;
  about: string;
  place: string;
  startsAt: string;
  calledOff: boolean;
  membersOnly: boolean;
  goingCount: number;
  going: boolean;
  canManage: boolean;
}
/** Something that happened in a theatre or nearby. */
export interface Happening {
  id: string;
  kind: 'work' | 'interpretation' | 'challenge' | 'joined' | 'theatre';
  at: string;
  person: Profile | null;
  theatre: { id: string; name: string } | null;
  work: WorkCard | null;
  challenge: { id: string; title: string } | null;
}
/** The living part of a member's homepage. */
export interface Happenings {
  updates: Update[];
  news: Update[];
  /** By other people, in the member's own theatres. */
  activity: Happening[];
  /** The member's city, or empty. `around` is what happens there outside their theatres. */
  city: string;
  around: Happening[];
  /** Tags on works shared, liked or collected in the past 7 days. */
  tags: { tag: string; count: number }[];
  busyTheatres: TheatreCard[];
}

/** What someone opened to find KALA: a link shared from the app, or "direct" for everything else. */
export type SharedKind = 'work' | 'collection' | 'challenge' | 'theatre';
export type Arrival = SharedKind | 'direct';
/** `of` counts only the people, or works, the question applies to so far. */
export interface Part { n: number; of: number }
export interface GroupNumbers {
  joined: number;
  /** Creators: published within 7 days. Viewers: followed, commented, collected or published within 7 days. */
  acted: Part;
  back7: Part;
  back30: Part;
  /** Entered a challenge in the past 7 days, out of those who visited in them. */
  entered: Part;
  posted: Part;
}
/** Totals for KALA's moderators, who aren't counted themselves. Days are India's, and weeks start on Friday. */
export interface LaunchNumbers {
  creators: GroupNumbers;
  viewers: GroupNumbers;
  shared: Part;
  /** Challenge entries with at least one interpretation. */
  answered: Part;
  works: number;
  /** Eight weeks, this one first. */
  weeks: { start: string; joined: number; active: number; entries: number; interpretations: number }[];
}

export type ErrorCode =
  | 'signed_out' | 'not_available' | 'not_allowed' | 'invalid' | 'username_taken'
  | 'rate_limited' | 'already_requested' | 'too_soon';

export class KalaError extends Error {
  constructor(public code: ErrorCode, message: string) { super(message); this.name = 'KalaError'; }
}

export interface SuspensionView {
  /** 'posting' is the lighter one: they can look, and make nothing new. */
  scope: 'everything' | 'posting';
  reason: ReportReason;
  note: string;
  since: string;
  /** Null when it's for good. */
  until: string | null;
}
/** A decision about the caller, which they can answer once. */
export interface Decision {
  id: string;
  action: 'hide' | 'suspend' | 'suspend_for_good' | 'restrict';
  targetType: ReportTarget;
  subject: string;
  reason: ReportReason;
  createdAt: string;
  appeal: { statement: string; createdAt: string; decidedAt: string | null; restored: boolean | null; answer: string } | null;
}
export interface Standing { suspension: SuspensionView | null; decisions: Decision[] }

export interface AppealView {
  id: string;
  person: Profile;
  action: Decision['action'];
  targetType: ReportTarget;
  targetId: string;
  subject: string;
  reason: ReportReason;
  note: string;
  decidedAt: string;
  decidedBy: string | null;
  statement: string;
  createdAt: string;
  /** False for whoever took the decision or agreed to it. */
  mayDecide: boolean;
}
export interface ComplaintView { id: string; number: number; kind: ComplaintKind; name: string; email: string; link: string; details: string; createdAt: string }
export interface ComplaintStatus { number: number; kind: ComplaintKind; createdAt: string; answeredAt: string | null; answer: string }
/** What moderators have waiting, besides reports. */
export interface Desk {
  /** Whether work reported for nudity or child safety is hidden before a moderator looks. */
  hideAtOnce: boolean;
  appeals: AppealView[];
  /** Suspensions for good that need a second moderator. */
  toApprove: { id: string; person: Profile; reason: ReportReason; note: string; until: string; mine: boolean }[];
  complaints: ComplaintView[];
}
export interface MemberState { person: Profile; joinedAt: string; lastSignIn: string | null; emailConfirmed: boolean; strikes: number; wrongReports: number; suspension: SuspensionView | null }
export type ChoiceKind = 'usage' | 'suggestions' | 'marketing';
export const DECISIONS = {
  hide: 'Hidden', dismiss: 'Kept up', hold: 'Hidden until checked', suspend: 'Suspended', suspend_for_good: 'Suspended for good', lift: 'Suspension ended',
  restrict: 'Stopped from posting', take: 'Report taken', setting: 'Setting changed', restore: 'Restored after an appeal', uphold: 'Kept after an appeal', answer_complaint: 'Complaint answered',
} as const;
export interface LoggedDecision { id: string; action: keyof typeof DECISIONS; targetType: ReportTarget | 'complaint'; subject: string; reason: string; note: string; rules: string; createdAt: string; moderator: string | null; owner: string | null }
export interface UseNumbers {
  /** This week, and the week before. */
  events: { event: string; week: number; before: number }[];
  errors: { message: string; place: string; platform: string; version: string; n: number; lastAt: string }[];
}

export type GuideStep = 'share' | 'mean' | 'feel' | 'say' | 'theatre' | 'meet' | 'reply';
/** First steps a member has taken. `at` says where a step can happen: a work's id, a username for `meet`, or empty for anywhere. */
export interface GuideProgress { done: GuideStep[]; at: Partial<Record<GuideStep, string>> }
