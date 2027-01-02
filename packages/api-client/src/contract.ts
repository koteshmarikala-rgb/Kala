import type {
  FileKind, GuideProgress,
  Arrival, ArtistCard, ChoiceKind, ChallengeCard, ChallengeDetail, CollectionCard, CollectionDetail, ComplaintStatus, ConnectionView, Conversation, ConversationCard, Desk, EventCard, Feeling, Happenings, HomeSections, LaunchNumbers, LoggedDecision, MemberState, NotificationKind,
  NotificationView, Profile, ProfileDetail, ReportTarget, PlaceCard, PlaceDetail, ReportView, ShowcaseCard, ShowcaseDetail, Standing, Suggestion, TheatreCard, TheatreDetail, TheatreRole, Update, UseNumbers, VideoCard, Win, WorkCard, WorkDetail,
} from '@kala/types';
import type {
  ChallengeFields, CollectionFields, ComplaintFields, ConnectionRequest, EventFields, NewWorkFields, OnboardingInput, ProfileUpdate, PlaceFields, ReportFields, ShowcaseFields, SuspensionFields, TheatreFields, UpdateFields, WorkFields,
} from '@kala/schemas';

/** Send either a file or, for a written piece, `body`. */
export interface NewWork extends NewWorkFields {
  /** People to ask to put their names on it too. They need to be connected with the caller. */
  withIds?: string[];
  file: Blob | null;
  /** Compressed preview for grids. Null for audio and for video without a poster. */
  thumb: Blob | null;
  width: number;
  height: number;
  seconds?: number;
  /** What sendFile gave back. The files are there already, so only the words are sent now. */
  sent?: SentFile | null;
}

export interface SentFile { id: string; kind: FileKind; mediaPath: string; thumbPath: string | null }

export interface Search {
  q?: string; discipline?: string; city?: string;
  /** From 0. Without it, the best ones come at once. Each page has PAGE_SIZE at most, and a shorter one is the last. */
  page?: number;
}
export const PAGE_SIZE = 24;
export interface WorkSearch extends Search {
  /** 'new' is for works nobody has felt anything about yet. */
  mood?: Feeling | 'new';
}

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
  /** Whether Google sign-in is switched on, so that nobody meets a button that fails. */
  googleReady(): Promise<boolean>;
  /** Goes to Google, which brings the person back to `returnTo`. The demo signs in straight away. */
  signInWithGoogle(returnTo: string): Promise<'signed_in' | 'leaving'>;
  /** Counts what people do, and what went wrong, without saying who. Never fails. */
  /** Keeps what the caller agreed to, in the words they read. */
  setChoice(kind: ChoiceKind, agreed: boolean, wording: string): Promise<void>;
  recordUse(events: Record<string, number>): Promise<void>;
  recordError(message: string, place: string, version: string): Promise<void>;
  /** Calls back when someone signs in or out, for example in another tab. Returns a way to stop. */
  onSessionChange(changed: () => void): () => void;
  signOut(): Promise<void>;
  usernameAvailable(name: string): Promise<boolean>;
  completeOnboarding(input: OnboardingInput): Promise<Profile>;
  /** Notes that the caller used KALA today. Safe to repeat. */
  recordVisit(): Promise<void>;
  /** Notes how someone who just joined found KALA. Only the first answer counts. */
  recordArrival(via: Arrival): Promise<void>;
  updateProfile(patch: ProfileUpdate): Promise<void>;
  /** Puts a work in the member's spotlight, which holds three, or takes it out. */
  setPinned(workId: string, on: boolean): Promise<void>;
  /** The ids of the works in the member's own spotlight. */
  mySpotlight(): Promise<string[]>;
  setAvatar(image: Blob | null): Promise<void>;
  setNotificationMuted(kind: NotificationKind, muted: boolean): Promise<void>;
  exportData(): Promise<string>;
  deleteAccount(): Promise<void>;

  featured(): Promise<{ works: WorkCard[]; collections: CollectionCard[] }>;
  home(): Promise<HomeSections>;
  /** News, what's happening in the member's theatres and city, and trends. */
  happenings(): Promise<Happenings>;
  /** One theatre's updates, or KALA's own. Newest first. Visitors can see these too. */
  updates(theatreId?: string): Promise<Update[]>;
  /** For a theatre's directors. Without a theatre it's from KALA, and only moderators can. */
  postUpdate(f: UpdateFields, theatreId?: string): Promise<void>;
  deleteUpdate(id: string): Promise<void>;
  /** What's coming up, soonest first: in one theatre and its clubs, or everywhere the caller can look. */
  events(theatreId?: string): Promise<EventCard[]>;
  /** Directors only. With `id` it changes an event that's there. */
  saveEvent(theatreId: string, f: EventFields, id?: string): Promise<string>;
  /** Called off, it stays in sight for those who were going. `off` false brings it back. */
  callOffEvent(id: string, off: boolean): Promise<void>;
  setGoing(id: string, going: boolean): Promise<void>;
  cities(): Promise<string[]>;
  discoverArtists(s: Search): Promise<ArtistCard[]>;
  discoverWorks(s: WorkSearch): Promise<WorkCard[]>;
  discoverCollections(s: Search): Promise<CollectionCard[]>;
  notInterested(personId: string): Promise<void>;

  /** Up to three people or theatres that fit the caller. */
  suggestions(): Promise<Suggestion[]>;

  /** Newest first. Visitors can see these too. */
  videos(): Promise<VideoCard[]>;

  work(id: string): Promise<WorkDetail>;
  /** Sends a work's files ahead, while its words are being written. Only their owner can open them until the work is shared. */
  sendFile(input: Pick<NewWork, 'thumb' | 'seconds'> & { file: Blob }): Promise<SentFile>;
  /** Deletes files that were sent ahead and not used. Files of a shared work stay. */
  dropFile(sent: SentFile): Promise<void>;
  createWork(input: NewWork): Promise<string>;
  updateWork(id: string, fields: WorkFields): Promise<void>;
  deleteWork(id: string): Promise<void>;
  /** Asks a connection to put their name on the caller's work. It shows once they say yes. */
  askMaker(workId: string, personId: string): Promise<void>;
  answerMaker(workId: string, accept: boolean): Promise<void>;
  /** The owner takes a name off, or a maker takes off their own. */
  removeMaker(workId: string, personId: string): Promise<void>;
  setLiked(workId: string, liked: boolean): Promise<void>;
  /** A like with a word, so it counts as one. Null takes the like back. */
  setFeeling(workId: string, feeling: Feeling | null): Promise<void>;
  /** What the caller sees in someone else's work, once for each work. It opens the artist's meaning and what others saw. */
  shareView(workId: string, body: string): Promise<void>;
  addComment(workId: string, body: string, parentId?: string): Promise<void>;
  deleteComment(id: string): Promise<void>;

  /** Separates someone's interpretation from the caller's own work. It stays up on its own. */
  unlinkInterpretation(workId: string): Promise<void>;

  /** Open ones first. Visitors can see these too. */
  challenges(): Promise<ChallengeCard[]>;
  challenge(id: string): Promise<ChallengeDetail>;
  /** Without a theatre it's for everyone on KALA, and only moderators can add it. Directors add their theatre's. */
  createChallenge(f: ChallengeFields, theatreId?: string): Promise<string>;
  updateChallenge(id: string, f: ChallengeFields): Promise<void>;
  /** The works made for it stay on KALA. */
  deleteChallenge(id: string): Promise<void>;
  /** One vote for each challenge, and never for your own work. Null takes it back. */
  castVote(challengeId: string, workId: string | null): Promise<void>;
  /** For moderators: makes this the challenge of the week, in place of any other. */
  featureChallenge(id: string, on: boolean): Promise<void>;
  /** The people running a challenge choose one answer as its example. */
  setExample(challengeId: string, workId: string | null): Promise<void>;
  /** Works chosen in recent challenges that are over. */
  winners(): Promise<Win[]>;
  setPicked(workId: string, picked: boolean): Promise<void>;

  /** The caller's own first. Visitors can see these too. */
  theatres(): Promise<TheatreCard[]>;
  theatre(id: string): Promise<TheatreDetail>;
  /** Any member can open one, and becomes its first director. */
  /** With `partOf` it's a club inside that theatre, which any of its members can start. */
  createTheatre(f: TheatreFields, partOf?: string): Promise<string>;
  /** For its directors and KALA moderators. Closing it to outsiders makes the work already in it members-only. */
  updateTheatre(id: string, f: TheatreFields): Promise<void>;
  /** Its challenges go with it. Works stay on KALA; members-only ones are then visible to their owner alone. */
  deleteTheatre(id: string): Promise<void>;
  joinTheatre(id: string, inviteCode?: string): Promise<void>;
  leaveTheatre(id: string): Promise<void>;
  /** Directors take a club off their theatre's page. The club carries on by itself. */
  releaseClub(clubId: string): Promise<void>;
  /** What stands at the top of a theatre's page. Null lets the app choose. */
  setStar(id: string, star: TheatreDetail['star']): Promise<void>;
  /** "removed" also stops someone from joining again. */
  setTheatreRole(id: string, personId: string, role: TheatreRole | 'removed'): Promise<void>;

  /** Showcases open now, newest first. Visitors can see these too. */
  showcases(): Promise<ShowcaseCard[]>;
  showcase(id: string): Promise<ShowcaseDetail>;
  /** For directors. With `id` it changes that one. The artists are told. */
  saveShowcase(theatreId: string, f: ShowcaseFields, id?: string): Promise<string>;
  deleteShowcase(id: string): Promise<void>;
  /** An artist takes their own work down. */
  leaveShowcase(id: string, workId: string): Promise<void>;

  /** By name. A club uses its theatre's places, so either id gives the same ones. With a discipline, every place still comes, counting only that art form. */
  places(theatreId: string, s?: { discipline?: string }): Promise<PlaceCard[]>;
  place(id: string): Promise<PlaceDetail>;
  /** Any member can name a place; naming one that's there gives back its id. With `id`, a director renames or moves it. */
  savePlace(theatreId: string, f: PlaceFields, id?: string): Promise<string>;
  /** For directors. The works stay, without a place. */
  deletePlace(id: string): Promise<void>;

  /** With the ones the caller's theatres curate together. */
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

  /** Everyone the caller has written with, latest first, then connections they haven't written to yet. */
  conversations(): Promise<ConversationCard[]>;
  /** The newest `most` messages with one person. */
  conversation(username: string, most: number): Promise<Conversation>;
  /** Only connected people can write to each other. */
  sendMessage(personId: string, body: string): Promise<void>;
  markConversationRead(personId: string): Promise<void>;

  /** How far the member is with their first steps, worked out from what they have done. Nothing is stored for it. */
  guide(): Promise<GuideProgress>;
  /** `messages` counts conversations with something new. */
  badges(): Promise<{ messages: number; notifications: number; requests: number; reports: number }>;
  notifications(): Promise<NotificationView[]>;
  markNotificationsRead(): Promise<void>;

  report(type: ReportTarget, id: string, f: ReportFields): Promise<void>;
  reports(): Promise<ReportView[]>;
  resolveReport(id: string, action: 'dismiss' | 'hide'): Promise<void>;

  /** What KALA decided about the caller. Open to a suspended person. */
  standing(): Promise<Standing>;
  /** Asks for another look at a decision. Once for each. */
  appeal(decisionId: string, words: string): Promise<void>;
  /** For anyone, with or without an account. Gives a number to follow it by. */
  fileComplaint(f: ComplaintFields): Promise<number>;
  complaintStatus(number: number, email: string): Promise<ComplaintStatus>;

  /** The rest is for moderators. */
  desk(): Promise<Desk>;
  decideAppeal(id: string, restore: boolean, words: string): Promise<void>;
  answerComplaint(id: string, words: string): Promise<void>;
  /** By username, name, or a full email address. */
  findMembers(q: string): Promise<MemberState[]>;
  suspend(personId: string, f: SuspensionFields): Promise<void>;
  /** Says this moderator is on it. */
  takeReport(id: string): Promise<void>;
  setHideAtOnce(on: boolean): Promise<void>;
  approveSuspension(id: string): Promise<void>;
  liftSuspension(personId: string, words: string): Promise<void>;
  decisionLog(): Promise<LoggedDecision[]>;
  useNumbers(): Promise<UseNumbers>;

  /** Moderators only. */
  launchNumbers(): Promise<LaunchNumbers>;
  setFounding(personId: string, founding: boolean): Promise<void>;
  setFeatured(collectionId: string, featured: boolean): Promise<void>;
}
