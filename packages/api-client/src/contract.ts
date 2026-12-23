import type {
  ArtistCard, CollectionCard, CollectionDetail, ConnectionView, HomeSections, NotificationKind,
  NotificationView, Profile, ProfileDetail, ReportTarget, ReportView, WorkCard, WorkDetail,
} from '@kala/types';
import type {
  CollectionFields, ConnectionRequest, NewWorkFields, OnboardingInput, ProfileUpdate, ReportFields, WorkFields,
} from '@kala/schemas';

export interface NewWork extends NewWorkFields {
  file: Blob;
  /** Compressed preview for grids. Null for audio and for video without a poster. */
  thumb: Blob | null;
  width: number;
  height: number;
  seconds?: number;
}

export interface Search { q?: string; discipline?: string; city?: string }

/**
 * Everything a KALA client can ask of the backend. Web and mobile code depend on this
 * and nothing else. There are two implementations: Supabase, and a demo
 * that keeps its data in the browser.
 * The caller's identity always comes from the session, never from an argument.
 */
export interface KalaApi {
  session(): Promise<Profile | null>;
  /** The live app emails a link that opens `returnTo`. The demo signs in straight away. */
  signIn(email: string, returnTo: string): Promise<'signed_in' | 'check_email'>;
  /** Calls back when someone signs in or out, for example in another tab. Returns a way to stop. */
  onSessionChange(changed: () => void): () => void;
  signOut(): Promise<void>;
  usernameAvailable(name: string): Promise<boolean>;
  completeOnboarding(input: OnboardingInput): Promise<Profile>;
  updateProfile(patch: ProfileUpdate): Promise<void>;
  setAvatar(image: Blob | null): Promise<void>;
  setNotificationMuted(kind: NotificationKind, muted: boolean): Promise<void>;
  exportData(): Promise<string>;
  deleteAccount(): Promise<void>;

  featured(): Promise<{ works: WorkCard[]; collections: CollectionCard[] }>;
  home(): Promise<HomeSections>;
  cities(): Promise<string[]>;
  discoverArtists(s: Search): Promise<ArtistCard[]>;
  discoverWorks(s: Search): Promise<WorkCard[]>;
  discoverCollections(s: Search): Promise<CollectionCard[]>;
  notInterested(personId: string): Promise<void>;

  work(id: string): Promise<WorkDetail>;
  createWork(input: NewWork): Promise<string>;
  updateWork(id: string, fields: WorkFields): Promise<void>;
  deleteWork(id: string): Promise<void>;
  setLiked(workId: string, liked: boolean): Promise<void>;
  addComment(workId: string, body: string, parentId?: string): Promise<void>;
  deleteComment(id: string): Promise<void>;

  myCollections(workId?: string): Promise<CollectionCard[]>;
  collection(id: string): Promise<CollectionDetail>;
  createCollection(f: CollectionFields, firstWorkId?: string): Promise<string>;
  updateCollection(id: string, f: CollectionFields): Promise<void>;
  deleteCollection(id: string): Promise<void>;
  setInCollection(collectionId: string, workId: string, included: boolean): Promise<void>;
  reorderCollection(id: string, workIds: string[]): Promise<void>;

  profile(username: string): Promise<ProfileDetail>;
  setFollowing(personId: string, following: boolean): Promise<void>;
  requestConnection(personId: string, r: ConnectionRequest): Promise<void>;
  respondConnection(id: string, accept: boolean): Promise<void>;
  /** Withdraws a pending request or ends a connection. */
  removeConnection(id: string): Promise<void>;
  connections(): Promise<{ incoming: ConnectionView[]; outgoing: ConnectionView[]; connected: ConnectionView[] }>;
  setBlocked(personId: string, blocked: boolean): Promise<void>;
  blocked(): Promise<Profile[]>;

  badges(): Promise<{ notifications: number; requests: number; reports: number }>;
  notifications(): Promise<NotificationView[]>;
  markNotificationsRead(): Promise<void>;

  report(type: ReportTarget, id: string, f: ReportFields): Promise<void>;
  reports(): Promise<ReportView[]>;
  resolveReport(id: string, action: 'dismiss' | 'hide'): Promise<void>;
  setFeatured(collectionId: string, featured: boolean): Promise<void>;
}
