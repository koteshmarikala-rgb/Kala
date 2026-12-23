import type { NotificationKind } from '@kala/types';

export interface RawNotification {
  id: string; userId: string; kind: NotificationKind; actorId: string | null;
  workId: string | null; text: string | null; createdAt: string; read: boolean;
}

/** Follows, likes and collects are grouped per work and day; everything else is shown one by one. */
export function groupNotifications(rows: RawNotification[]): RawNotification[][] {
  const groups = new Map<string, RawNotification[]>();
  for (const n of [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const key = ['follow', 'like', 'collect'].includes(n.kind)
      ? [n.kind, n.workId, n.createdAt.slice(0, 10), n.read].join('|') : n.id;
    const g = groups.get(key);
    if (g) g.push(n); else groups.set(key, [n]);
  }
  return [...groups.values()];
}
