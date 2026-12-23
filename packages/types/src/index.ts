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
export type ReportTarget = 'work' | 'comment' | 'profile';
export type Severity = 'critical' | 'high' | 'medium' | 'low';

export const NOTIFICATION_KINDS = {
  follow: 'New followers',
  like: 'Likes on your work',
  comment: 'Comments and replies',
  collect: 'Your work added to a collection',
  connection_request: 'Connection requests',
  connection_accepted: 'Accepted connections',
  report_outcome: 'Outcomes of your reports',
  content_hidden: 'Moderation of your work',
} as const;
export type NotificationKind = keyof typeof NOTIFICATION_KINDS;

export type MediaKind = 'image' | 'audio' | 'video';

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  role: Role;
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
  ownershipConfirmed: boolean;
  hidden: boolean;
  createdAt: string;
}

export interface WorkCard extends Work {
  owner: Profile;
  /** Null when an audio or video work has no cover image. */
  thumbUrl: string | null;
  likeCount: number;
  liked: boolean;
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
  mediaUrl: string;
  comments: CommentView[];
  commentCount: number;
  inCollections: CollectionCard[];
  moreByOwner: WorkCard[];
}

export interface Collection {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  isPublic: boolean;
  featured: boolean;
  createdAt: string;
}
export interface CollectionCard extends Collection {
  owner: Profile;
  count: number;
  covers: string[];
  containsWork?: boolean;
  reason?: string;
}
export interface CollectionDetail extends CollectionCard { works: WorkCard[] }

export type ConnectionState = 'none' | 'incoming' | 'outgoing' | 'connected';
export interface ConnectionView {
  id: string;
  person: Profile;
  reason: ConnectionReason;
  note: string;
  createdAt: string;
}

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
}

export interface HomeSections {
  forYou: WorkCard[];
  artists: ArtistCard[];
  following: WorkCard[];
  collections: CollectionCard[];
  newArtists: WorkCard[];
  trending: WorkCard[];
}

export type ErrorCode =
  | 'signed_out' | 'not_available' | 'not_allowed' | 'invalid' | 'username_taken'
  | 'rate_limited' | 'already_requested' | 'too_soon';

export class KalaError extends Error {
  constructor(public code: ErrorCode, message: string) { super(message); this.name = 'KalaError'; }
}
