import type { Arrival, ChoiceKind, Challenge, Collection, Comment, ComplaintView, ConnectionReason, Feeling, LoggedDecision, Place, Profile, ReportReason, ReportTarget, SuspensionView, Theatre, TheatreDetail, TheatreRole, Update, Work } from '@kala/types';
import type { RawNotification } from '@kala/business-logic';

export type ProfileRow = Omit<Profile, 'avatarUrl' | 'stageRoles'> & { stageRoles?: Profile['stageRoles'] } & { email: string; avatar: string | null };
/** `media` and `thumb` are "art:<name>" or "tone:<name>" for samples, "clip:<name>" and "poster:<name>" for sample videos, and "file:<id>" for uploads. Written pieces have neither. */
export type WorkRow = Omit<Work, 'wantsFeedback'> & { wantsFeedback?: boolean; meaning?: string; placeId?: string | null; media: string | null; thumb: string | null };
export interface Pair { a: string; b: string; at: string }
export interface ConnectionRow {
  id: string; from: string; to: string; reason: ConnectionReason; note: string;
  status: 'pending' | 'accepted' | 'declined'; createdAt: string; respondedAt: string | null;
  /** The sender withdrew a request that had, unknown to them, been declined. */
  withdrawn?: boolean;
}
export interface MessageRow { id: string; from: string; to: string; body: string; createdAt: string; read: boolean }
export interface ReportRow {
  id: string; reporterId: string; targetType: ReportTarget; targetId: string; ownerId: string;
  reason: ReportReason; note: string; createdAt: string; status: 'open' | 'dismissed' | 'actioned';
  resolvedBy: string | null; resolvedAt: string | null; held?: boolean; takenBy?: string;
}
export interface ActionRow { id: string; moderatorId: string | null; targetType: LoggedDecision['targetType']; targetId: string; ownerId: string | null; subject: string; action: LoggedDecision['action']; reason: string; note: string; createdAt: string }

export interface Data {
  me: string | null;
  profiles: ProfileRow[];
  works: WorkRow[];
  challenges: (Challenge & { featured?: boolean; exampleId?: string | null })[];
  /** a is the voter, b the work. */
  votes: (Pair & { challengeId: string })[];
  theatres: (Theatre & { inviteCode: string; createdAt: string; partOf?: string | null; star?: TheatreDetail['star'] })[];
  /** a is the person, b the theatre. */
  members: (Pair & { role: TheatreRole | 'removed' })[];
  collections: Collection[];
  items: { collectionId: string; workId: string; position: number; at: string; by?: string }[];
  places: Place[];
  /** a is the person, b the work. */
  makers: (Pair & { accepted: boolean })[];
  showcases: { id: string; theatreId: string; title: string; statement: string; opensAt: string; closesAt: string | null; rooms: { workId: string; label: string }[] }[];
  likes: (Pair & { feeling?: Feeling })[];
  follows: Pair[];
  /** a is the person, b the work. */
  spotlight: Pair[];
  blocks: Pair[];
  dismissed: Pair[];
  comments: (Comment & { isView?: boolean })[];
  connections: ConnectionRow[];
  messages: MessageRow[];
  notifications: RawNotification[];
  reports: ReportRow[];
  hideAtOnce: boolean;
  choices: { userId: string; kind: ChoiceKind; agreed: boolean; wording: string; at: string }[];
  suspensions: (Omit<SuspensionView, 'since'> & { id: string; personId: string; since: string; forGood: boolean; decidedBy: string; approvedBy: string | null; liftedAt: string | null })[];
  /** Every decision, newest last. Nothing is taken out. */
  actions: ActionRow[];
  appeals: { id: string; actionId: string; personId: string; statement: string; createdAt: string; decidedAt: string | null; restored: boolean | null; answer: string }[];
  /** Removed comments, with their replies, and messages. */
  removed: { id: string; comments: Data['comments']; messages: MessageRow[] }[];
  complaints: (ComplaintView & { answeredAt: string | null; answer: string })[];
  use: Record<string, number>;
  /** Days each person used KALA, such as 2027-01-18. */
  visits: Record<string, string[]>;
  arrivals: Record<string, Arrival>;
  updates: { id: string; theatreId: string | null; authorId: string; kind: Update['kind']; body: string; link: string; createdAt: string }[];
  events: { id: string; theatreId: string; by: string; title: string; about: string; place: string; startsAt: string; calledOff: boolean }[];
  /** a is the person, b the event. */
  goers: Pair[];
  files: Record<string, Blob>;
}

export interface Store { load(): Promise<Data | null>; save(d: Data): Promise<void> }

export const memoryStore = (): Store => {
  let kept: Data | null = null;
  return { load: async () => kept, save: async (d) => { kept = d; } };
};

/** Keeps demo data in this browser. If storage is refused, the demo still works until reload. */
export function browserStore(name = 'kala-demo-v13'): Store {
  const open = () => new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('data');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open();
    try {
      return await new Promise<T>((ok, no) => {
        const tx = db.transaction('data', mode), req = f(tx.objectStore('data'));
        tx.oncomplete = () => ok(req.result);
        tx.onerror = tx.onabort = () => no(tx.error);
      });
    } finally { db.close(); }
  };
  return {
    load: () => run('readonly', (s) => s.get('all')).then((d) => (d as Data) ?? null, () => null),
    save: (d) => run('readwrite', (s) => s.put(d, 'all')).then(() => {}, () => console.warn('KALA demo: this browser would not save the change.')),
  };
}
